# Invoice upload feature flag demo

This README covers the Java API. The [React UI](Web/UI/README.md) uses a client-side SDK for button visibility and calls the backend for the final Scan Invoice decision.

Spring Boot 3.4 / Java 17+ backend with stateless eligibility and scan-validation endpoints. Supply your LaunchDarkly server SDK key and create the `upload-invoice` Boolean flag in the same environment.

## Run

```sh
git clone https://github.com/nvhoanganh/invoice-upload-feature-flag-demo.git
cd invoice-upload-feature-flag-demo
# Use Java 17+. On macOS with Homebrew Java 17:
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
export PATH="$JAVA_HOME/bin:$PATH"
export LAUNCHDARKLY_SDK_KEY="<your-test-environment-sdk-key>"
./mvnw package
java -jar target/invoice-upload-feature-flag-demo-1.0.0.jar
```

The Maven launcher downloads Maven and verifies its published checksum. The app listens on `127.0.0.1:8080`; use `PORT` to change it. Missing SDK key fails startup. Never commit the key.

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

All four inputs are required. Header names are case insensitive; query parameter names are exactly `consigneeGstIN` and `consignerGstIN`. This demo assumes the caller supplies trusted identity headers. It performs no sign-in or session handling. The scan action resolves registration keys from a small synthetic consignment map; no files are uploaded. A production gateway must authenticate callers and supply trusted headers.

## Scan action used by the UI

```sh
curl -i -X POST 'http://127.0.0.1:8080/ScanInvoice?consignmentID=consignment-a' \
  -H 'userID: user-123' -H 'BranchID: branch-a'
```

The frontend sends only user/branch headers and `consignmentID`. The server resolves both registration keys from the synthetic map in `App.java`, then calls its own `boolVariationDetail` every time. A client-side true result is never accepted as authorization. The request does not create a session.

| Consignment ID | Consignee registration | Consigner registration |
| --- | --- | --- |
| consignment-a | reg-consignee-a | reg-consigner-a |
| consignment-b | reg-consignee-b | reg-consigner-a |
| consignment-c | reg-consignee-c | reg-consigner-b |

- 200: `{"accepted":true,"reason":{...}}`; simulated scan accepted.
- 403: `{"accepted":false,"reason":{...}}`; flag denies the action.
- 503: `{"accepted":false,"reason":{"kind":"ERROR",...}}`; SDK could not evaluate.
- 400: missing/blank required input; 404: unknown consignment.

Replace the map with an authorized consignment/booking lookup in a real integration. This demonstration trusts caller identity headers, as requested; it does not authenticate the caller or establish branch/consignment ownership. Those checks belong to the production identity/gateway and data layer.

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
- `App.java`: both endpoints, commented consignment lookup, input validation, multi-context, and server SDK evaluation.
- `AppTest.java`: controller tests with a mocked SDK, covering context mapping, repeated scan checks, forged input, SDK errors and invalid consignments. No credentials required for tests.
- `ScanHttpTest.java`: runs the scan contract against an embedded HTTP server, verifying that an earlier approval cannot bypass a later denial. LaunchDarkly is mocked.

```sh
./mvnw test
```

Live flag evaluation requires your key and flag configuration; it has not been verified against a live environment. Use synthetic registration values for demonstrations. The SDK sends context/evaluation events to your LaunchDarkly environment.

References: [Java server SDK](https://launchdarkly.com/docs/sdk/server-side/java), [evaluation details](https://launchdarkly.github.io/java-core/lib/sdk/server/com/launchdarkly/sdk/EvaluationDetail.html).
