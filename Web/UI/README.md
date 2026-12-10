# Invoice Desk — React UI with server scan validation

The React UI uses the LaunchDarkly client-side JavaScript SDK v3 to show or hide Scan Invoice. Clicking the button calls the Java backend, which independently checks LaunchDarkly with its server SDK before approving the simulated scan.

## Run

Use Node.js 22.12+ (22 LTS) or 24+ (24 LTS).

```sh
cd Web/UI
npm ci
cp .env.example .env
# Set VITE_LAUNCHDARKLY_CLIENT_SIDE_ID in .env to your environment's client-side ID.
npm run dev
```

Open the URL printed by Vite (normally http://127.0.0.1:5173). Use a **client-side ID**, never a server SDK key. Vite exposes `VITE_` variables in the browser. The ID is public; `.env` is ignored. No live LaunchDarkly configuration is created by this project.

## Start the backend too

In a second terminal, follow the root README to start Spring Boot on port 8080 with `LAUNCHDARKLY_SDK_KEY`. Use a server SDK key and client-side ID from the **same environment**. Never put the server SDK key in `Web/UI/.env` or any `VITE_` variable.

Vite forwards `/ScanInvoice` to `http://127.0.0.1:8080`. Set `INVOICE_API_TARGET` in `Web/UI/.env` for a different backend address, then restart Vite. This is a development proxy; a deployed UI would need an equivalent same-origin reverse proxy.

## Demo flow

1. Pick Alex Morgan (`user-123`) or Sam Taylor (`user-456`), then Continue. This is a demo user selector, not authentication.
2. Use the Active branch dropdown in the header. Alex can switch between Branch A and Branch B. Sam can switch between Branch A, Branch B, and Branch C.
3. Select Acme (`reg-consignee-a`), Northstar (`reg-consignee-b`) or Cedar (`reg-consignee-c`) as the consignee GSTIN. Select Consigner A (`reg-consigner-a`) or Consigner B (`reg-consigner-b`) independently. All values are synthetic opaque keys.
4. **Scan Invoice** appears only when both GSTINs are selected and LaunchDarkly's Boolean flag `upload-invoice` returns true. Clicking calls `POST /ScanInvoice` with identity headers and both demo registration keys. Only a server approval completes the simulated scan; no camera or upload is used.

## Flag setup

In the environment matching the client-side ID, create or reuse Boolean flag `upload-invoice` and enable its availability to **SDKs using client-side ID**.

Example: segment `eligible-branch` includes branch-kind key `branch-a`; segment `eligible-gstin` includes gstin-kind key `reg-consignee-a`. Use one flag rule with **both** segment conditions (AND), serving true. Default and off variation false. This makes Branch A + Acme eligible; other combinations return false unless you add other targeting. Users are included in context so you can optionally target them too.

The multi-context contains:

```json
{
  "kind": "multi",
  "user": {"key": "user-123"},
  "branch": {"key": "branch-a"},
  "gstin": {"key": "reg-consignee-a"},
  "consignerGstin": {"key": "reg-consigner-a"}
}
```

The context includes each registration kind once it is selected. The scan button stays hidden until both GSTINs are selected. The existing four-input `GET /CanUploadInvoice` example remains available separately.

### Current Selection panel

The browser reads `show-current-selection` from the shared SDK context. Create a client-side Boolean flag with false as the default and off variation. Add two separate rules that serve true:

- The `user` context key is `user-456` (Sam Taylor).
- The `branch` context key is `branch-c` (Branch C).

Either rule is enough. The panel does not require a GSTIN selection or call `identify()` itself.

## Read the code

- `src/AppContext.jsx`: holds the signed-in user, active branch, and selected GSTINs and identifies the shared LaunchDarkly context. The demo stores the user and branch in tab-scoped `sessionStorage` and clears them on sign-out.
- `src/Home.jsx`: renders the GSTIN selectors and handles the scan, including cancellation when a selection changes.
- `src/launchDarklySession.js`: serializes identification for the anonymous login screen, the signed-in workspace, and selection changes. Sign-out identifies the anonymous context again.
- `src/useBooleanFlag.js`: reads and subscribes to Boolean flags by key from the shared context.
- `src/scanInvoice.js`: sends the scan request; no client eligibility Boolean is transmitted.
- `vite.config.js`: development proxy to Spring Boot.
- `src/App.test.jsx`: mocked SDK/API tests for context mapping, live flag events, server approval/denial, network failure and stale response cancellation.

```sh
npm test
npm run build
```

Tests use a mocked SDK; they do not prove your live targeting configuration. Without a client-side ID the screens work but scanning stays hidden with a setup message. UI flag visibility is presentation logic. The backend decision is required for the demo scan. Identity headers are trusted only for this example; a production gateway must authenticate callers and supply/validate identity and branch access.

## Request contract

The scan request uses the two selected registration keys as query parameters.

```http
POST /ScanInvoice?consigneeGstIN=reg-consignee-a&consignerGstIN=reg-consigner-a
userID: user-123
BranchID: branch-a
```

A fresh server SDK evaluation of `upload-invoice` returns `200 {"accepted":true,"reason":{...}}`, or `403 {"accepted":false,"reason":{...}}` when denied or when the evaluation reason is `FALLTHROUGH`. SDK evaluation errors return 503. The UI also blocks on network failures and ignores responses after a selection change/sign-out.
