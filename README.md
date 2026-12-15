# Invoice upload feature flag demo

This README covers the Java API. The [Angular UI](Web/UI/README.md) uses a client-side SDK for button visibility and calls the backend for the final Scan Invoice decision.

Spring Boot 3.4 / Java 17+ backend with stateless eligibility and scan-validation endpoints. Supply your LaunchDarkly server SDK key and create the `upload-invoice` Boolean flag in the same environment.

## Run locally from the VS Code terminal

Open the repository folder in VS Code. Choose **Terminal → New Terminal** and start each service in its own terminal. The commands below use Bash or Zsh.

### Terminal 1 · Java API

Use Java 17 or newer. If VS Code's terminal cannot find Java, set `JAVA_HOME` to your installed JDK in the root `.env` or export it in the terminal. The launcher adds the JDK to its `PATH`.

Set `LAUNCHDARKLY_SDK_KEY` in the root `.env` as a shell assignment or export it in your current terminal. From the repository root, run:

```sh
./runbackend.sh
```

The Maven wrapper downloads Maven and the build dependencies. The API listens on port `8080`. Use [invoice-api.rest](invoice-api.rest) with the VS Code REST Client extension to send sample requests.

### Terminal 2 · Angular frontend

Use Node.js 22.22.3+ (22 LTS), 24.15+ (24 LTS), or 26+. From the repository root, run:

```sh
[ -f Web/UI/.env ] || cp Web/UI/.env.example Web/UI/.env
```

Set `LAUNCHDARKLY_CLIENT_SIDE_ID` in `Web/UI/.env` to the public client-side ID from the same LaunchDarkly environment as the backend SDK key. Then run:

From the repository root, run:

```sh
./runbfrontend.sh
```

The script syncs frontend dependencies for the current branch with `npm ci`. Open [Invoice Desk](http://127.0.0.1:5173/) using `./runbfrontend.sh --port 5174` if that port is occupied. Angular forwards scan requests to the Java API. Keep the server SDK key in the root `.env`.

Press **Ctrl+C** in each terminal to stop its service.

## Endpoint

```sh
curl -sG http://127.0.0.1:8080/CanUploadInvoice \
  -H 'userID: user-123' \
  -H 'BranchID: branch-a' \
  --data-urlencode 'consigneeGstIN=reg-consignee-a' \
  --data-urlencode 'consignerGstIN=reg-consigner-a'
```

Example responses, determined by your flag configuration:

```json
{"canUploadInvoice":true,"reason":{"kind":"RULE_MATCH","ruleIndex":0,"ruleId":"your-rule-id"}}
```

```json
{"canUploadInvoice":false,"reason":{"kind":"FALLTHROUGH"}}
```

`reason` is the SDK's structured evaluation reason. Other kinds include `OFF`, `TARGET_MATCH`, `PREREQUISITE_FAILED` and `ERROR`. For errors, the Boolean fallback is false and the reason includes `errorKind`, such as `FLAG_NOT_FOUND` or `CLIENT_NOT_READY`. HTTP 200 indicates an evaluation response, including SDK error fallbacks. Missing or blank inputs return HTTP 400.

All four inputs are required. Header names are case insensitive; query parameter names are exactly `consigneeGstIN` and `consignerGstIN`. This demo assumes the caller supplies trusted identity headers. It performs no sign-in or session handling. The scan action uses the supplied registration keys and simulates the scan. A production gateway must authenticate callers and supply trusted headers.

## Scan action used by the UI

```sh
curl -i -X POST 'http://127.0.0.1:8080/ScanInvoice?consigneeGstIN=reg-consignee-a&consignerGstIN=reg-consigner-a' \
  -H 'userID: user-123' -H 'BranchID: branch-a'
```

The frontend sends the identity headers and both registration keys. The server calls its own `boolVariationDetail` for each scan request.

- 200: `{"accepted":true,"reason":{...}}`; simulated scan accepted.
- 403: `{"accepted":false,"reason":{...}}`; flag denies the action or returns a `FALLTHROUGH` reason.
- 503: `{"accepted":false,"reason":{"kind":"ERROR",...}}`; SDK could not evaluate.
- 400: missing/blank required input.

In an integrated application, validate that the caller is authorized to use the supplied registration keys.

## Contexts and flag configuration

Every request builds one multi-context:

| Context kind | Context key comes from |
| --- | --- |
| `user` | `userID` header |
| `branch` | `BranchID` header |
| `gstin` | `consigneeGstIN` query parameter |
| `consignerGstin` | `consignerGstIN` query parameter |

The consignee keeps the `gstin` kind from the original eligibility example. The consigner has a separate kind so the two registrations cannot overwrite each other. Both are available for targeting; the following rule uses the consignee only.

Create the flag yourself:

1. Boolean flag key `upload-invoice`.
2. Segment `eligible-branch`: branch context key `branch-a`.
3. Segment `eligible-gstin`: gstin context key `reg-consignee-a`.
4. One rule requiring **both** branch membership in `eligible-branch` **AND** gstin membership in `eligible-gstin`; serve true.
5. Default/fallthrough false and off variation false. Enable targeting. Avoid other overrides when trying this example.

Change either query parameter or either header and call again to get a fresh evaluation. There is one shared `LDClient`, closed on shutdown, and no per-request `identify()`.

## Code and verification

- `LaunchDarklyConfig.java`: creates the SDK client from `LAUNCHDARKLY_SDK_KEY`.
- `App.java`: eligibility and scan endpoints.
- `InvoiceEligibilityService.java`: validates each request and evaluates the flag with a fresh multi-context and the shared server SDK client.
- `AppTest.java`: controller tests with a mocked SDK, covering context mapping, repeated scan checks, forged input, SDK errors and missing or blank inputs. No credentials required for tests.
- `ScanHttpTest.java`: runs the scan contract against an embedded HTTP server, verifying that an earlier approval cannot bypass a later denial. LaunchDarkly is mocked.

```sh
./mvnw test
```

Live flag evaluation requires your key and flag configuration; it has not been verified against a live environment. Use synthetic registration values for demonstrations. The SDK sends context/evaluation events to your LaunchDarkly environment.

References: [Java server SDK](https://launchdarkly.com/docs/sdk/server-side/java), [evaluation details](https://launchdarkly.github.io/java-core/lib/sdk/server/com/launchdarkly/sdk/EvaluationDetail.html).
