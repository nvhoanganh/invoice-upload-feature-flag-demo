import React, { useEffect, useRef, useState } from "react";
import { scanInvoice } from "./scanInvoice";
import { useInvoiceFlag } from "./useInvoiceFlag";
import "./style.css";

// Synthetic review data only: no customer names or registrations.
const users = [
  { key: "user-123", name: "Alex Morgan", role: "Operations executive" },
  { key: "user-456", name: "Sam Taylor", role: "Branch supervisor" },
];
const branches = [
  { key: "branch-a", name: "Central Branch" },
  { key: "branch-b", name: "North Branch" },
  { key: "branch-c", name: "West Branch" },
];
const consignees = [
  {
    key: "reg-consignee-a",
    consignerGstin: "reg-consigner-a",
    name: "Acme Distribution",
  },
  {
    key: "reg-consignee-b",
    consignerGstin: "reg-consigner-a",
    name: "Northstar Retail",
  },
  {
    key: "reg-consignee-c",
    consignerGstin: "reg-consigner-b",
    name: "Cedar Trading",
  },
];

// Demo login: selection stays in React state; no password or server session.
export default function App() {
  const [selectedUser, setSelectedUser] = useState(users[0].key);
  const [user, setUser] = useState(null);
  if (user) return <Workspace user={user} onSignOut={() => setUser(null)} />;
  return (
    <main className="login">
      <div className="brand">
        ▦ <span>Invoice Desk</span>
      </div>
      <section className="login-card">
        <span className="eyebrow">STAFF WORKSPACE</span>
        <h1>
          Your branch.
          <br />
          Your next delivery.
        </h1>
        <p>Select a demo staff member to get started.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setUser(users.find((item) => item.key === selectedUser));
          }}
        >
          <label htmlFor="staff">Staff member</label>
          <select
            id="staff"
            value={selectedUser}
            onChange={(event) => setSelectedUser(event.target.value)}
          >
            {users.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
          <button className="primary" type="submit">
            Continue <span>→</span>
          </button>
        </form>
        <p className="small">Demo sign-in · predefined users</p>
      </section>
      <p className="login-footer">INVOICE OPERATIONS, SIMPLIFIED.</p>
    </main>
  );
}

function Workspace({ user, onSignOut }) {
  const [branch, setBranch] = useState(branches[0].key);
  const [consignee, setConsignee] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const request = useRef(null);

  // Abort on selection changes/sign-out so an old response cannot update the new screen.
  const clearScan = () => {
    request.current?.abort();
    request.current = null;
    setChecking(false);
    setMessage("");
  };
  useEffect(() => () => request.current?.abort(), []);

  async function handleScan() {
    if (!allowed || checking) return;
    const selected = consignees.find((item) => item.key === consignee);
    if (!selected) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setMessage("");
    try {
      // The backend evaluates the submitted registrations with its own SDK.
      const result = await scanInvoice(
        user.key,
        branch,
        selected.key,
        selected.consignerGstin,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setMessage(
          result.accepted
            ? `Server approved scan (${result.reason.kind}). Demo scan complete.`
            : `Server rejected scan (${result.reason?.kind || result.error}).`,
        );
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          "Could not validate scan. Check that the backend is running.",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setChecking(false);
      }
    }
  }

  // The browser flag controls presentation only; the server is the final scan gate.
  const context = {
    kind: "multi",
    user: { key: user.key },
    branch: { key: branch },
    ...(consignee ? { gstin: { key: consignee } } : {}),
  };
  const { allowed, status } = useInvoiceFlag(context, Boolean(consignee));
  return (
    <div className="workspace">
      <header>
        <div className="brand">
          ▦ <span>Invoice Desk</span>
        </div>
        <label className="branch-label">
          Active branch
          <select
            aria-label="Active branch"
            value={branch}
            onChange={(event) => {
              clearScan();
              setBranch(event.target.value);
            }}
          >
            {branches.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="account">
          <span className="avatar">
            {user.name
              .split(" ")
              .map((part) => part[0])
              .join("")}
          </span>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <button className="text-button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className="content">
        <div className="breadcrumb">
          Workspace <span>/</span> Invoice capture
        </div>
        <div className="page-heading">
          <div>
            <span className="eyebrow">DAILY OPERATIONS</span>
            <h1>Invoice capture</h1>
            <p>Select the destination consignee to see available actions.</p>
          </div>
          <span className="badge">
            ● {branches.find((item) => item.key === branch).name}
          </span>
        </div>
        <div className="grid">
          <section className="card">
            <div className="card-title">
              <span className="step">01</span>
              <div>
                <h2>Destination details</h2>
                <p>Choose the consignee registration for this invoice.</p>
              </div>
            </div>
            <label htmlFor="consignee">Consignee GSTIN</label>
            <select
              id="consignee"
              value={consignee}
              onChange={(event) => {
                clearScan();
                setConsignee(event.target.value);
              }}
            >
              <option value="">Select a consignee</option>
              {consignees.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.name} · {item.key}
                </option>
              ))}
            </select>
            <p className="hint">
              Synthetic registration keys for demonstration.
            </p>
            <div className="actions">
              <div>
                <h3>Capture an invoice</h3>
                <p>
                  {!consignee
                    ? "Select a consignee to continue."
                    : allowed
                      ? "Invoice scanning is available for your selection."
                      : "Invoice scanning is unavailable for this selection."}
                </p>
              </div>
              {allowed && (
                <button
                  className="primary"
                  disabled={checking}
                  onClick={handleScan}
                >
                  {checking ? "Validating…" : "▣ Scan Invoice"}
                </button>
              )}
            </div>
            {message && (
              <p className="success" role="status">
                {message}
              </p>
            )}
          </section>
          <aside className="card summary">
            <span className="eyebrow">CURRENT SELECTION</span>
            <h2>Ready for your next step</h2>
            <dl>
              <dt>Staff</dt>
              <dd>{user.name}</dd>
              <dt>Branch</dt>
              <dd>{branches.find((item) => item.key === branch).name}</dd>
              <dt>Consignee</dt>
              <dd>
                {consignees.find((item) => item.key === consignee)?.name ||
                  "Not selected"}
              </dd>
            </dl>
            <div className="connection" role="status">
              <span className={status === "Connected" ? "dot online" : "dot"} />
              {status}
            </div>
          </aside>
        </div>
        <footer>
          Invoice Desk <span>React + server validation · synthetic data</span>
        </footer>
      </main>
    </div>
  );
}
