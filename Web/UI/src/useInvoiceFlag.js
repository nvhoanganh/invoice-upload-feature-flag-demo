import { useEffect, useRef, useState } from "react";
import * as LDClient from "launchdarkly-js-client-sdk";

/**
 * Client-side presentation gate. One SDK instance per signed-in workspace.
 * Every selection is identified with a fresh multi-context; false is the safe fallback.
 * The server independently validates the scan when the button is clicked.
 */
export function useInvoiceFlag(context, hasRegistrations) {
  const client = useRef(null);
  const queue = useRef(Promise.resolve());
  const [result, setResult] = useState({
    signature: "",
    allowed: false,
    status: "Connecting…",
  });
  // Stable dependency: re-rendering alone must not trigger another identify request.
  const signature = JSON.stringify(context);
  const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID;

  useEffect(() => {
    if (!clientSideId) return;
    let active = true;
    let sdk = client.current;
    const firstContext = !sdk;
    if (firstContext) {
      sdk = LDClient.initialize(clientSideId, JSON.parse(signature), {
        evaluationReasons: true,
      });
      // A browser uses the public client-side ID, never the Java server SDK key.
      client.current = sdk;
    }
    const readFlag = () => {
      if (!active) return;
      const detail = sdk.variationDetail("upload-invoice", false);
      setResult({
        signature,
        allowed: hasRegistrations && detail.value === true,
        status:
          detail.reason?.kind === "ERROR"
            ? `Flag unavailable: ${detail.reason.errorKind}`
            : "Connected",
      });
    };
    // Serialize context changes so an older identify cannot finish after a newer one.
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        if (firstContext) await sdk.waitForInitialization(5);
        if (client.current !== sdk || (!firstContext && !active)) return;
        await sdk.identify(JSON.parse(signature));
        if (active) {
          readFlag();
          // Flag edits in LaunchDarkly update the button without reloading the page.
          sdk.on("change:upload-invoice", readFlag);
        }
      })
      .catch(() => {
        if (active)
          setResult({
            signature,
            allowed: false,
            status: "Unable to connect to LaunchDarkly",
          });
      });
    return () => {
      active = false;
      sdk.off("change:upload-invoice", readFlag);
    };
  }, [signature, hasRegistrations, clientSideId]);

  useEffect(
    () => () => {
      client.current?.close();
      client.current = null;
    },
    [],
  );

  if (!clientSideId)
    return {
      allowed: false,
      status: "Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID to connect",
    };
  // Never display a previous context’s true result while a new selection is loading.
  if (result.signature !== signature)
    return { allowed: false, status: "Checking availability…" };
  return result;
}
