// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen, waitFor, cleanup, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import App from "./App";

const sdk = vi.hoisted(() => ({
  context: null,
  override: null,
  listeners: new Map(),
  delay: null,
  identify: vi.fn(),
  waitForInitialization: vi.fn(async () => {}),
  close: vi.fn(),
}));
vi.mock("launchdarkly-js-client-sdk", () => ({
  initialize: vi.fn((id, context) => {
    sdk.context = context;
    const selectionPanelEnabled = () =>
      sdk.context.user?.key === "user-456" || sdk.context.branch?.key === "branch-c";
    return {
      waitForInitialization: sdk.waitForInitialization,
      close: sdk.close,
      identify: async (context) => {
        sdk.identify(context);
        if (sdk.delay) await sdk.delay;
        const previous = selectionPanelEnabled();
        sdk.context = context;
        const current = selectionPanelEnabled();
        if (previous !== current) {
          sdk.listeners.get("change:show-current-selection")?.forEach((listener) => listener(current));
        }
      },
      variationDetail: (key) => ({
        value:
          key === "show-current-selection"
            ? selectionPanelEnabled()
            : sdk.override ??
              (sdk.context.branch?.key === "branch-a" &&
                sdk.context.gstin?.key === "reg-consignee-a"),
        reason: { kind: "RULE_MATCH" },
      }),
      on: (event, listener) => {
        if (!sdk.listeners.has(event)) sdk.listeners.set(event, new Set());
        sdk.listeners.get(event).add(listener);
      },
      off: (event, listener) => sdk.listeners.get(event)?.delete(listener),
    };
  }),
}));

beforeEach(() => {
  sessionStorage.clear();
  vi.stubEnv("VITE_LAUNCHDARKLY_CLIENT_SIDE_ID", "test-client-id");
  sdk.context = null;
  sdk.override = null;
  sdk.delay = null;
  sdk.listeners.clear();
  vi.clearAllMocks();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ accepted: true, reason: { kind: "RULE_MATCH" } }),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
async function login(userKey = "user-123") {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await user.selectOptions(screen.getByLabelText("Staff member"), userKey);
  await user.click(screen.getByRole("button", { name: /Continue/ }));
  return user;
}
async function enable(user) {
  await user.selectOptions(
    screen.getByLabelText("Consignee GSTIN"),
    "reg-consignee-a",
  );
  await user.selectOptions(screen.getByLabelText("Consigner GSTIN"), "reg-consigner-b");
  await screen.findByRole("button", { name: /Scan Invoice/ });
}

test("login selects predefined user; missing consigner hides scan even if flag true", async () => {
  sdk.override = true;
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await user.selectOptions(screen.getByLabelText("Staff member"), "user-456");
  await user.click(screen.getByRole("button", { name: /Continue/ }));
  await screen.findByText("Connected");
  expect(sdk.context.user.key).toBe("user-456");
  expect(screen.getByText("CURRENT SELECTION")).toBeTruthy();
  expect(sdk.identify).toHaveBeenCalledTimes(2);
  expect(sdk.identify).toHaveBeenNthCalledWith(1, { kind: "user", anonymous: true });
  expect(sdk.identify).toHaveBeenNthCalledWith(2, {
    kind: "multi",
    user: { key: "user-456" },
    branch: { key: "branch-a" },
  });
  expect(Array.from(screen.getByLabelText("Active branch").options, (option) => option.value))
    .toEqual(["branch-a", "branch-b", "branch-c"]);
  await user.selectOptions(screen.getByLabelText("Consignee GSTIN"), "reg-consignee-a");
  await waitFor(() => expect(sdk.context.gstin?.key).toBe("reg-consignee-a"));
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
});

test("eligible selection shows scan; branch and consignee changes hide it", async () => {
  const user = await login();
  await screen.findByText("Connected");
  expect(screen.queryByText("CURRENT SELECTION")).toBeNull();
  expect(Array.from(screen.getByLabelText("Active branch").options, (option) => option.value))
    .toEqual(["branch-a", "branch-b"]);
  await enable(user);
  expect(sdk.context.gstin.key).toBe("reg-consignee-a");
  expect(sdk.context.consignerGstin.key).toBe("reg-consigner-b");
  expect(sdk.identify).toHaveBeenCalledTimes(4);
  expect(sdk.identify).toHaveBeenLastCalledWith({
    kind: "multi",
    user: { key: "user-123" },
    branch: { key: "branch-a" },
    gstin: { key: "reg-consignee-a" },
    consignerGstin: { key: "reg-consigner-b" },
  });
  await user.click(screen.getByRole("button", { name: /Scan Invoice/ }));
  await screen.findByText(/Server approved scan/);
  expect(fetch).toHaveBeenCalledWith(
    "/ScanInvoice?consigneeGstIN=reg-consignee-a&consignerGstIN=reg-consigner-b",
    expect.objectContaining({
      method: "POST",
      headers: { userID: "user-123", BranchID: "branch-a" },
    }),
  );
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-b");
  await waitFor(() => expect(sdk.context.branch.key).toBe("branch-b"));
  expect(sdk.identify).toHaveBeenCalledTimes(5);
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-a");
  await screen.findByRole("button", { name: /Scan Invoice/ });
  await user.selectOptions(
    screen.getByLabelText("Consignee GSTIN"),
    "reg-consignee-b",
  );
  await waitFor(() => expect(sdk.context.gstin.key).toBe("reg-consignee-b"));
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
});

test("pending context updates hide old eligibility and newest selection wins", async () => {
  const user = await login("user-456");
  await enable(user);
  let finish;
  sdk.delay = new Promise((resolve) => {
    finish = resolve;
  });
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-b");
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-c");
  await act(async () => {
    finish();
  });
  await waitFor(() => expect(sdk.context.branch.key).toBe("branch-c"));
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
});

test("live flag change hides scan and sign-out restores the anonymous context", async () => {
  const user = await login();
  await enable(user);
  await act(async () => {
    sdk.override = false;
    sdk.listeners.get("change:upload-invoice")?.forEach((listener) => listener());
  });
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  expect(screen.getByLabelText("Staff member")).toBeTruthy();
  await waitFor(() => expect(sdk.identify).toHaveBeenLastCalledWith({
    kind: "user", anonymous: true,
  }));
  expect(sessionStorage.getItem("invoice-desk-session")).toBeNull();
  expect(sdk.close).not.toHaveBeenCalled();

  sdk.identify.mockClear();
  await user.click(screen.getByRole("button", { name: /Continue/ }));
  await screen.findByText("Connected");
  expect(screen.getByLabelText("Consignee GSTIN").value).toBe("");
  expect(screen.getByLabelText("Consigner GSTIN").value).toBe("");
  expect(sdk.identify).toHaveBeenCalledExactlyOnceWith({
    kind: "multi",
    user: { key: "user-123" },
    branch: { key: "branch-a" },
  });
});

test("without client-side ID scan stays hidden and setup message is shown", async () => {
  vi.stubEnv("VITE_LAUNCHDARKLY_CLIENT_SIDE_ID", "");
  const user = await login();
  await user.selectOptions(
    screen.getByLabelText("Consignee GSTIN"),
    "reg-consignee-a",
  );
  expect(screen.getByText(/Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Scan Invoice/ })).toBeNull();
});

// A visible client-side button is never enough to approve the action.
test("server deny and SDK error do not complete the scan", async () => {
  const user = await login();
  await enable(user);
  fetch.mockResolvedValueOnce({
    ok: false,
    status: 403,
    json: async () => ({ accepted: false, reason: { kind: "FALLTHROUGH" } }),
  });
  await user.click(screen.getByRole("button", { name: /Scan Invoice/ }));
  await screen.findByText("Server rejected scan (FALLTHROUGH).");
  expect(screen.queryByText(/Demo scan complete/)).toBeNull();
  fetch.mockResolvedValueOnce({
    ok: false,
    status: 503,
    json: async () => ({
      accepted: false,
      reason: { kind: "ERROR", errorKind: "CLIENT_NOT_READY" },
    }),
  });
  await user.click(screen.getByRole("button", { name: /Scan Invoice/ }));
  await screen.findByText("Server rejected scan (ERROR).");
});

test("network failures fail closed", async () => {
  const user = await login();
  await enable(user);
  fetch.mockRejectedValueOnce(new Error("offline"));
  await user.click(screen.getByRole("button", { name: /Scan Invoice/ }));
  await screen.findByText(/Could not validate scan/);
  expect(screen.queryByText(/Demo scan complete/)).toBeNull();
});

test("changing branch cancels pending scan and ignores stale success", async () => {
  const user = await login();
  await enable(user);
  let finish;
  fetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await user.click(screen.getByRole("button", { name: /Scan Invoice/ }));
  expect(screen.getByRole("button", { name: "Validating…" }).disabled).toBe(
    true,
  );
  expect(screen.getByLabelText("Consigner GSTIN").disabled).toBe(true);
  const signal = fetch.mock.calls[0][1].signal;
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-b");
  expect(signal.aborted).toBe(true);
  expect(screen.getByLabelText("Consigner GSTIN").disabled).toBe(false);
  await act(async () => {
    finish({
      ok: true,
      status: 200,
      json: async () => ({ accepted: true, reason: { kind: "RULE_MATCH" } }),
    });
  });
  expect(screen.queryByText(/Demo scan complete/)).toBeNull();
});

test("reload restores the demo user and branch without restoring GSTINs", async () => {
  const user = await login("user-456");
  await enable(user);
  await user.selectOptions(screen.getByLabelText("Active branch"), "branch-c");
  await waitFor(() => expect(sdk.context.branch.key).toBe("branch-c"));
  cleanup();
  expect(sdk.close).toHaveBeenCalledOnce();
  sdk.identify.mockClear();

  render(
    <MemoryRouter initialEntries={["/home"]}>
      <App />
    </MemoryRouter>,
  );

  await screen.findByText("Connected");
  expect(screen.getByLabelText("Active branch").value).toBe("branch-c");
  expect(screen.getByLabelText("Consignee GSTIN").value).toBe("");
  expect(screen.getByLabelText("Consigner GSTIN").value).toBe("");
  expect(sdk.identify).toHaveBeenCalledExactlyOnceWith({
    kind: "multi",
    user: { key: "user-456" },
    branch: { key: "branch-c" },
  });
});
