# Invoice Desk — Angular UI with Java scan validation

This branch replaces the React UI with Angular 22 standalone components and signals. It keeps the same demo users, branches, GSTIN selectors, LaunchDarkly flag keys and Java API contract. The Java backend is unchanged. The React version remains on `react-launchdarkly-sdk`.

Angular uses the standard **LaunchDarkly JavaScript browser SDK v4** (`@launchdarkly/js-client-sdk`), wrapped in one injectable singleton service. There is no React dependency or separate Angular-specific LaunchDarkly SDK.

## Run

Use Node **22.22.3+ in the 22 LTS line**, **24.15+**, or **26+**. Node 23 is not a supported Angular runtime. Java requires 17+.

From the repository root:

```sh
cp Web/UI/.env.example Web/UI/.env
# Set LAUNCHDARKLY_CLIENT_SIDE_ID in that file to your public client-side ID.
./runbfrontend.sh
```

Open http://127.0.0.1:5173. Use `./runbfrontend.sh --port 5174` if another frontend owns 5173. Alternatively:

```sh
cd Web/UI
npm ci
npm start
```

The launcher runs `npm ci` after branch switches to prevent stale React/Angular dependencies. Stop with Ctrl+C.

The existing ignored `.env.local`/`.env` files can still use `VITE_LAUNCHDARKLY_CLIENT_SIDE_ID` from the React branch. New setup uses `LAUNCHDARKLY_CLIENT_SIDE_ID`. The config generator reads UI `.env.local`, UI `.env`, then the root `.env`, without replacing already-set shell values. Only the public ID is written to an ignored generated TypeScript file; server SDK keys and API tokens are never bundled. Restart the frontend after changing configuration. Without an ID, the screens work, but Scan Invoice stays hidden with a setup message.

## Java API

In another terminal at the repository root:

```sh
# Set LAUNCHDARKLY_SDK_KEY and, if needed, JAVA_HOME in the root .env.
./runbackend.sh
```

Use a server SDK key and client-side ID from the **same LaunchDarkly environment**. Never put the server key in a browser configuration. Angular's development server proxies `/ScanInvoice` to `http://127.0.0.1:8080`. Set `INVOICE_API_TARGET` in the ignored UI `.env` to use another backend. Deployed frontends need an equivalent same-origin reverse proxy.

## Demo flow

1. Select Alex Morgan (`user-123`) or Sam Taylor (`user-456`) and Continue. This is a demo selector, not authentication.
2. Change Active branch in the header. Alex has Branch A/B; Sam has Branch A/B/C.
3. Select the consigner and consignee GSTIN independently. All values are synthetic opaque registration keys.
4. Scan Invoice appears only after both selections are present and `upload-invoice` evaluates to true for the current context.
5. Clicking it sends a fresh request to Java. Only the server's explicit approval completes the simulated scan. No camera, file upload or payment is performed.
6. Changing a selection or signing out aborts a pending scan and discards stale results. Flags remain hidden while context identification is pending. Live flag changes update the screen without reloading.

## LaunchDarkly setup

Create/reuse Boolean flag **`upload-invoice`**, available to **SDKs using client-side ID**, in the matching environment. A sample rule:

- Segment `eligible-branch` includes **branch** context key `branch-a`.
- Segment `eligible-gstin` includes **gstin** context key `reg-consignee-a`.
- One rule requires membership in **both** segments (AND) and serves true.
- Default/fallthrough and off variations are false.

The browser sends the same multi-context kinds as Java:

```json
{
  "kind": "multi",
  "user": {"key": "user-123"},
  "branch": {"key": "branch-a"},
  "gstin": {"key": "reg-consignee-a"},
  "consignerGstin": {"key": "reg-consigner-a"}
}
```

Registration kinds are included only once selected. The two registrations cannot overwrite one another. There is one SDK instance per app; `identify()` updates its current browser context. The Java SDK independently builds a fresh context per request without `identify()`.

### Current Selection panel

The separate client-side flag **`show-current-selection`** controls the summary panel. For the original example, use false as default/off and two separate true rules: user key `user-456`, or branch key `branch-c`. The summary does not require GSTIN selections. No live flag configuration is created or modified by this code.

## Request contract (unchanged)

```http
POST /ScanInvoice?consigneeGstIN=reg-consignee-a&consignerGstIN=reg-consigner-a
userID: user-123
BranchID: branch-a
```

No client-side eligibility result is sent. Java re-evaluates `upload-invoice`:

- 200 + `accepted:true`: completes the simulated scan.
- 403: denied, including a `FALLTHROUGH` reason even if that variation is true.
- 503: SDK evaluation error; no action is accepted.
- Network/proxy failure: displays an error and does not complete the scan.

The original `GET /CanUploadInvoice` endpoint is unchanged. Identity headers are trusted **only for this demo**. Production needs authenticated identity, server-side branch/registration authorisation and an appropriate deployment proxy. Browser visibility alone is not access control.

## Read the code

- `src/app/workspace.service.ts`: selection state, tab-scoped demo login/branch persistence and multi-context construction.
- `src/app/launchdarkly.service.ts`: one browser SDK, readiness, serialized context changes, live subscriptions and shutdown. Stale context results cannot authorize the current screen.
- `src/app/components/login.component.ts`: staff dropdown.
- `src/app/components/navigation-bar.component.ts`: independent branch selector and sign-out.
- `src/app/components/registration-selector.component.ts`: reusable, independent GSTIN selector.
- `src/app/components/home.component.ts`: flag-controlled actions and cancellable scan state.
- `src/app/scan-invoice.service.ts`: HttpClient request to the unchanged Java endpoint.
- `src/app/app.routes.ts`: demo navigation guards.
- `scripts/write-env.mjs`: allowlists the public browser ID.
- `proxy.conf.mjs`: development-only Java proxy.

## Verify

```sh
cd Web/UI
npm ci
npm test
npm run build
cd ../..
./mvnw test
```

Angular tests cover context mapping, independent selectors, allowed branches, live flag updates, server approvals/denials, failures, startup timeouts, stale identification, cancellation, sign-out and restored state. Tests mock the SDK/HTTP connection; they do not verify a customer's live targeting. Java tests include its real embedded HTTP entry point with a mocked server SDK. The branch's GitHub Actions workflow repeats these checks without credentials.

References: [Angular setup](https://angular.dev/installation), [Angular version compatibility](https://angular.dev/reference/versions), [LaunchDarkly JavaScript SDK](https://launchdarkly.com/docs/sdk/client-side/javascript).
