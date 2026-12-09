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
2. Switch between Central (`branch-a`), North (`branch-b`) and West (`branch-c`) branches in the header.
3. Select Acme (`reg-consignee-a`), Northstar (`reg-consignee-b`) or Cedar (`reg-consignee-c`) as the consignee GSTIN. All values are synthetic opaque keys.
4. **Scan Invoice** appears only when a consignee is selected and LaunchDarkly's Boolean flag `upload-invoice` returns true. Clicking calls `POST /ScanInvoice` with identity headers and the selected consignment ID. Only a server approval completes the simulated scan; no camera or upload is used.

## Flag setup

In the environment matching the client-side ID, create or reuse Boolean flag `upload-invoice` and enable its availability to **SDKs using client-side ID**.

Example: segment `eligible-branch` includes branch-kind key `branch-a`; segment `eligible-gstin` includes gstin-kind key `reg-consignee-a`. Use one flag rule with **both** segment conditions (AND), serving true. Default and off variation false. This makes Central + Acme eligible; other combinations return false unless you add other targeting. Users are included in context so you can optionally target them too.

The multi-context contains:

```json
{
  "kind": "multi",
  "user": {"key": "user-123"},
  "branch": {"key": "branch-a"},
  "gstin": {"key": "reg-consignee-a"}
}
```

Before consignee selection, `gstin` is omitted and the button is always hidden. The frontend has no consigner input. Its selected consignee maps to a stored consignment used by the backend action. The existing four-input `GET /CanUploadInvoice` example remains available separately.

## Read the code

- `src/App.jsx`: predefined options, both screens, and the scan handler. Comments explain the presentation gate, server check and cancellation of stale requests.
- `src/useInvoiceFlag.js`: initializes one client on sign-in, calls `identify()` when branch/consignee changes, listens for live flag changes, and closes on sign-out. Pending/failed evaluations hide the button. Context changes are serialized to avoid stale results.
- `src/scanInvoice.js`: sends the scan request; no client eligibility Boolean is transmitted.
- `vite.config.js`: development proxy to Spring Boot.
- `src/App.test.jsx`: mocked SDK/API tests for context mapping, live flag events, server approval/denial, network failure and stale response cancellation.

```sh
npm test
npm run build
```

Tests use a mocked SDK; they do not prove your live targeting configuration. Without a client-side ID the screens work but scanning stays hidden with a setup message. UI flag visibility is presentation logic. The backend decision is required for the demo scan. Identity headers are trusted only for this example; a production gateway must authenticate callers and supply/validate identity and branch access.

## Request contract

| Consignee selected in UI | `consignmentID` sent | Server-resolved consignee / consigner |
| --- | --- | --- |
| Acme | `consignment-a` | `reg-consignee-a` / `reg-consigner-a` |
| Northstar | `consignment-b` | `reg-consignee-b` / `reg-consigner-a` |
| Cedar | `consignment-c` | `reg-consignee-c` / `reg-consigner-b` |

These are synthetic fixtures, not real consignment or GSTIN values. A consignment ID identifies a stored shipment; it is distinct from its consignee registration.

```http
POST /ScanInvoice?consignmentID=consignment-a
userID: user-123
BranchID: branch-a
```

A fresh server SDK evaluation of `upload-invoice` returns `200 {"accepted":true,"reason":{...}}`, or `403 {"accepted":false,"reason":{...}}` when denied. SDK evaluation errors return 503, and unknown consignments return 404. The UI also blocks on network failures and ignores responses after a selection change/sign-out.
