# Invoice Desk — standalone React UI

Independent of the Spring Boot backend. This app calls LaunchDarkly directly using the client-side JavaScript SDK v3 and React. It never calls `CanUploadInvoice` or any other backend endpoint.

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

## Demo flow

1. Pick Alex Morgan (`user-123`) or Sam Taylor (`user-456`), then Continue. This is a demo user selector, not authentication.
2. Switch between Central (`branch-a`), North (`branch-b`) and West (`branch-c`) branches in the header.
3. Select Acme (`reg-consignee-a`), Northstar (`reg-consignee-b`) or Cedar (`reg-consignee-c`) as the consignee GSTIN. All values are synthetic opaque keys.
4. **Scan Invoice** appears only when a consignee is selected and LaunchDarkly's Boolean flag `upload-invoice` returns true. Clicking simulates a scan; no camera or upload is used.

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

Before consignee selection, `gstin` is omitted and the button is always hidden. The frontend has no consigner input and is independent of the backend's four-input example.

## Read the code

- `src/App.jsx`: predefined options and both screens; conditionally renders Scan Invoice.
- `src/useInvoiceFlag.js`: initializes one client on sign-in, calls `identify()` when branch/consignee changes, listens for live flag changes, and closes on sign-out. Pending/failed evaluations hide the button. Context changes are serialized to avoid stale results.
- `src/App.test.jsx`: mocked SDK tests for screens, context mapping, eligibility changes, pending updates and live flag events.

```sh
npm test
npm run build
```

Tests use a mocked SDK; they do not prove your live targeting configuration. Without a client-side ID the screens work but scanning stays hidden with a setup message. UI flag visibility is presentation logic, not authorization for a real upload operation.
