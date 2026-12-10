import React, { createContext, useContext, useEffect, useState } from "react";
import { useInitializationStatus, useLDClient } from "@launchdarkly/react-sdk";
import { branches, users } from "./testData";

const AppContext = createContext(null);
const storageKey = "invoice-desk-session";
// The browser SDK assigns a key to an anonymous context without one.
const anonymousContext = { kind: "user", anonymous: true };

// Build one shared targeting context from the current app selections.
function workspaceContext(workspace) {
  if (!workspace) return anonymousContext;
  return {
    kind: "multi",
    user: { key: workspace.user.key },
    branch: { key: workspace.branch },
    ...(workspace.consignee ? { gstin: { key: workspace.consignee } } : {}),
    ...(workspace.consigner ? { consignerGstin: { key: workspace.consigner } } : {}),
  };
}

function defaultBranch(user) {
  return branches.find((branch) => user.branchKeys.includes(branch.key)).key;
}

function restoreWorkspace() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    const user = users.find((staff) => staff.key === saved?.userKey);
    if (user) {
      const branch = user.branchKeys.includes(saved.branch) ? saved.branch : defaultBranch(user);
      return { user, branch, consignee: "", consigner: "" };
    }
  } catch {
    // A blocked storage API or an invalid value should still allow demo login.
  }
  return null;
}

export function AppProvider({ children }) {
  const [workspace, setWorkspace] = useState(restoreWorkspace);
  const [identification, setIdentification] = useState(null);
  const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID;
  const user = workspace?.user ?? null;
  const branch = workspace?.branch;
  const signature = JSON.stringify(workspaceContext(workspace));
  const currentIdentification = identification?.signature === signature ? identification : null;
  const flagsReady = Boolean(currentIdentification?.ready);
  const flagStatus = clientSideId
    ? currentIdentification?.status ?? "Checking availability…"
    : "Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID to connect";

  useEffect(() => {
    try {
      if (user) {
        sessionStorage.setItem(storageKey, JSON.stringify({
          userKey: user.key,
          branch,
        }));
      } else {
        sessionStorage.removeItem(storageKey);
      }
    } catch {
      // Keep the current workspace usable when browser storage is unavailable.
    }
  }, [user, branch]);

  function signIn(user) {
    setWorkspace({ user, branch: defaultBranch(user), consignee: "", consigner: "" });
  }

  function setBranch(branch) {
    setWorkspace((current) => {
      if (!current?.user.branchKeys.includes(branch)) return current;
      return { ...current, branch };
    });
  }

  return (
    <AppContext.Provider
      value={{
        ...workspace,
        user,
        flagsReady,
        flagStatus,
        signIn,
        signOut: () => setWorkspace(null),
        setBranch,
        setConsignee: (consignee) => setWorkspace((current) => current && { ...current, consignee }),
        setConsigner: (consigner) => setWorkspace((current) => current && { ...current, consigner }),
      }}
    >
      {clientSideId && (
        <LaunchDarklyContextSync signature={signature} onIdentification={setIdentification} />
      )}
      {children}
    </AppContext.Provider>
  );
}

function LaunchDarklyContextSync({ signature, onIdentification }) {
  const client = useLDClient();
  const { status: initializationStatus } = useInitializationStatus();

  // Keep identity updates in one place. The React SDK handles flag subscriptions.
  useEffect(() => {
    if (initializationStatus === "failed" || initializationStatus === "timeout") {
      onIdentification({ signature, ready: false, status: "Unable to connect to LaunchDarkly" });
    }
    if (initializationStatus !== "complete") return;

    let active = true;
    // Apply the selected user, branch, and GSTINs to the shared SDK client.
    // Show flag results once identification completes for this context.
    client.identify(JSON.parse(signature)).then(({ status }) => {
      if (!active) return;
      const ready = status === "completed";
      onIdentification({
        signature,
        ready,
        status: ready ? "Connected" : "Unable to connect to LaunchDarkly",
      });
    });

    return () => {
      active = false;
    };
  }, [client, initializationStatus, onIdentification, signature]);

  return null;
}

export function useAppContext() {
  return useContext(AppContext);
}
