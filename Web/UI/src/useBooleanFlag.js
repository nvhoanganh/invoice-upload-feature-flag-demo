import { useEffect, useState } from "react";
import { useAppContext } from "./AppContext";

export function useBooleanFlag(flagKey) {
  const { flagSession, flagContext, flagStatus } = useAppContext();
  const client = flagSession?.client;
  const [result, setResult] = useState(null);

  // The plain JavaScript SDK exposes events. This effect keeps React state in
  // sync and removes the listener on cleanup. The React Web SDK's
  // useBoolVariation(flagKey, false) handles both for us.
  useEffect(() => {
    if (!client || !flagContext) return;
    const event = `change:${flagKey}`;
    const readFlag = () => {
      const detail = client.variationDetail(flagKey, false);
      const error = detail.reason?.kind === "ERROR" ? detail.reason.errorKind : null;
      setResult({
        client,
        flagContext,
        flagKey,
        enabled: detail.value === true,
        status: error ? `Flag unavailable: ${error}` : "Connected",
      });
    };

    client.on(event, readFlag);
    readFlag();
    return () => client.off(event, readFlag);
  }, [client, flagContext, flagKey]);

  if (!flagContext) return { enabled: false, status: flagStatus };
  if (result?.client !== client || result.flagContext !== flagContext || result.flagKey !== flagKey) {
    return { enabled: false, status: "Checking availability…" };
  }
  return result;
}
