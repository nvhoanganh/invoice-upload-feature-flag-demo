import { useBoolVariation, useBoolVariationDetail } from "@launchdarkly/react-sdk";
import React, { useEffect, useRef, useState } from "react";
import { scanInvoice } from "./scanInvoice";
import { branches, consignees, consigners } from "./testData";
import { useAppContext } from "./AppContext";

export default function Home() {
  return import.meta.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID
    ? <FlaggedHome />
    : <InvoiceHome />;
}

function FlaggedHome() {
  const { flagsReady } = useAppContext();
  const uploadInvoice = useBoolVariationDetail("upload-invoice", false);
  const showCurrentSelection = useBoolVariation("show-current-selection", false);
  return (
    <InvoiceHome
      canScan={flagsReady && uploadInvoice.value}
      showCurrentSelection={flagsReady && showCurrentSelection}
      flagError={flagsReady && uploadInvoice.reason?.kind === "ERROR" ? uploadInvoice.reason.errorKind : null}
    />
  );
}

function InvoiceHome({ canScan = false, showCurrentSelection = false, flagError = null }) {
  const { user, branch, consignee, consigner, setConsignee, setConsigner, flagStatus } = useAppContext();
  const hasRegistrations = Boolean(consignee && consigner);
  const allowed = hasRegistrations && canScan;
  const status = flagError ? `Flag unavailable: ${flagError}` : flagStatus;
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const request = useRef(null);

  // Abort on selection changes/sign-out so an old response cannot update the new screen.
  useEffect(() => {
    request.current = null;
    setChecking(false);
    setMessage("");
    return () => request.current?.abort();
  }, [branch, consignee, consigner]);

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
            disabled={checking}
            onChange={(event) => setConsigner(event.target.value)}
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
            onChange={(event) => setConsignee(event.target.value)}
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
          <div className="connection" role="status">
            <span className={status === "Connected" ? "dot online" : "dot"} />
            {status}
          </div>
        </section>
        {showCurrentSelection && (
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
          </aside>
        )}
      </div>
    </>
  );
}
