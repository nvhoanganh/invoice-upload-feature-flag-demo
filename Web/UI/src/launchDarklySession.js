import * as LDClient from "launchdarkly-js-client-sdk";

// One SDK client per app mount. It starts with a saved workspace or an
// anonymous context. AppContext supplies subsequent targeting changes.
// identify() changes this client's active context, so requests run in order.
export function startLaunchDarklySession(context, clientSideId) {
  const client = LDClient.initialize(clientSideId, context, { evaluationReasons: true });
  let closed = false;
  let identifiedSignature;

  async function identifyContext(signature) {
    // The provider can request the same context that was applied at startup.
    // Reuse that successful identification.
    if (closed || identifiedSignature === signature) return;
    await client.identify(JSON.parse(signature));
    identifiedSignature = signature;
  }

  // Identify explicitly after initialization. Queue context changes behind
  // startup so they cannot race the initial flag fetch.
  let queue = client.waitForInitialization(5)
    .then(() => identifyContext(JSON.stringify(context)));
  // Handle startup failures so later requests can retry through the queue.
  queue.catch(() => {});

  return {
    client,
    identify(signature, isCurrent = () => true) {
      // Recover the queue after a failed request. The caller tells us whether its
      // selection is still current when this work reaches the front.
      queue = queue.catch(() => {}).then(() => {
        if (isCurrent()) return identifyContext(signature);
      });
      return queue;
    },
    close() {
      // Unmount closes the SDK and prevents queued work from starting.
      closed = true;
      client.close();
    },
  };
}
