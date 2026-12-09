import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { scanInvoice } from "./scanInvoice";
import { branches, consignees, consigners } from "./testData";
import { useInvoiceFlag } from "./useInvoiceFlag";

export default function Home() {
  const { user, branch } = useOutletContext();
  const [consignee, setConsignee] = useState("");
  const [consigner, setConsigner] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const request = useRef(null);

  // Abort on selection changes/sign-out so an old response cannot update the new screen.
  const clearScan = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setChecking(false);
    setMessage("");
  }, []);

  useLayoutEffect(() => {
    clearScan();
    return () => request.current?.abort();
  }, [branch, clearScan]);

  async function handleScan() {
    if (!allowed || checking) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setMessage("");
    try {
      // The backend evaluates the submitted registrations with its own SDK.
      const result = await scanInvoice(
        user.key,
        branch,
        consignee,
        consigner,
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
    ...(consigner ? { consignerGstin: { key: consigner } } : {}),
  };
  const hasRegistrations = Boolean(consignee && consigner);
  const { allowed, status } = useInvoiceFlag(context, hasRegistrations);
  return (
    <>
      <div className="breadcrumb">
        Workspace <span>/</span> Invoice capture
      </div>
      <div className="page-heading">
        <div>
          <span className="eyebrow">DAILY OPERATIONS</span>
          <h1>Invoice capture</h1>
          <p>Select both GSTINs to see available actions.</p>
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
              <h2>Shipment details</h2>
              <p>Choose the consigner and consignee registrations.</p>
            </div>
          </div>
          <label htmlFor="consigner">Consigner GSTIN</label>
          <select
            id="consigner"
            value={consigner}
            onChange={(event) => {
              clearScan();
              setConsigner(event.target.value);
            }}
          >
            <option value="">Select a consigner</option>
            {consigners.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name} · {item.key}
              </option>
            ))}
          </select>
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
                {!hasRegistrations
                  ? "Select both GSTINs to continue."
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
            <dt>Consigner</dt>
            <dd>
              {consigners.find((item) => item.key === consigner)?.name ||
                "Not selected"}
            </dd>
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
    </>
  );
}
