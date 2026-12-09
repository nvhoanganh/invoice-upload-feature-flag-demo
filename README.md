# Invoice upload feature flag demo

Synthetic backend demonstration of branch and consignee registration targeting. Spring Boot 3.4.13, Java 17+, LaunchDarkly Java server SDK 7.19.2. No live project changes are made by this project.

## Run

```sh
git clone https://github.com/nvhoanganh/invoice-upload-feature-flag-demo.git
cd invoice-upload-feature-flag-demo
# macOS with Homebrew Java 17 (otherwise use your Java 17+ installation):
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
export PATH="$JAVA_HOME/bin:$PATH"
./mvnw package
export LAUNCHDARKLY_SDK_KEY="<your-test-environment-sdk-key>"
java -jar target/invoice-upload-feature-flag-demo-1.0.0.jar
```

The small Maven launcher downloads Maven 3.9.9 from Maven Central into a temporary cache and verifies its published SHA-512 checksum. Initial build requires internet for dependencies. The app connects to LaunchDarkly using `LAUNCHDARKLY_SDK_KEY`. Configure the flag below in the same environment as the key. Bound to **127.0.0.1:8080**; set `PORT` to change it.

## Show the flow

Use a dedicated cookie jar (contains the demo session):

```sh
curl -s -c /tmp/invoice-upload.cookies -H 'Content-Type: application/json' \
  -d '{"userId":"staff-a"}' http://127.0.0.1:8080/session
curl -s -b /tmp/invoice-upload.cookies http://127.0.0.1:8080/bookings/booking-a
# No consignee: canUploadInvoice=false
curl -s -b /tmp/invoice-upload.cookies -X PUT -H 'Content-Type: application/json' \
  -d '{"consigneeId":"consignee-a"}' http://127.0.0.1:8080/bookings/booking-a/consignee
# Eligible branch-a + consignee-a: canUploadInvoice=true
curl -s -b /tmp/invoice-upload.cookies -X POST http://127.0.0.1:8080/bookings/booking-a/invoice
curl -s -b /tmp/invoice-upload.cookies -X PUT -H 'Content-Type: application/json' \
  -d '{"branchId":"branch-b"}' http://127.0.0.1:8080/session/branch
curl -s -b /tmp/invoice-upload.cookies http://127.0.0.1:8080/bookings/booking-a
# canUploadInvoice=false: UI would hide the upload option after fetching this response
curl -i -b /tmp/invoice-upload.cookies -X POST http://127.0.0.1:8080/bookings/booking-a/invoice
# 403: upload re-evaluates current server selection, regardless of earlier eligibility
```

Switch back to branch-a then select consignee-b for the ineligible registration case. Select `{"consigneeId":null}` to clear the destination. No page is included; curl is the demo entry point.

## Identity and authorization fixtures

| Staff | Default / assigned branches | Booking |
| --- | --- | --- |
| staff-a | branch-a / branch-a, branch-b, branch-c | booking-a, accessible only in branch-a or branch-b |
| staff-b | branch-b / branch-b | booking-b, accessible only in branch-b |

Both bookings allow consignee-a and consignee-b. Their registrations are server-resolved opaque keys `reg-opaque-a` (eligible) and `reg-opaque-b` (ineligible). These represent **consignee GST registrations**, not branch identifiers and not real GSTINs.

`POST /session` is an intentionally passwordless synthetic staff selector for local demonstrations, **not production authentication**. It creates a new server-side session and resets selections; later endpoints trust only that session. They do not accept user identity from headers or request fields. Branch membership and booking ownership/branch access are checked on every booking operation. Unknown consignees are rejected; no authoritative GSTIN or eligibility field is accepted from the client. Upload is simulated and stores no file.

Loopback binding and SameSite=Strict cookies keep this a local demo. Production requires real authentication/SSO, CSRF protection, secure cookies/TLS, persistent booking state, concurrency handling, upload validation and storage. Do not expose this demo publicly.

## LaunchDarkly rule

There is one shared `LDClient` Spring bean, closed on shutdown. Each check with a selected consignee builds a multi-context with exact kinds **user**, **branch**, **gstin**, then calls:

```java
client.boolVariation("upload-invoice", context, false);
```

No per-request `identify()` is used. Without a selected consignee the result is false before evaluation.

In a **test** environment, manually configure a Boolean flag `upload-invoice` with:

1. Segment `eligible-branch`: include branch-kind key `branch-a`.
2. Segment `eligible-gstin`: include gstin-kind key `reg-opaque-a`.
3. **One flag rule with two AND clauses**: branch context is in `eligible-branch` **AND** gstin context is in `eligible-gstin`; serve true.
4. Default/fallthrough false; off variation false. Enable targeting to exercise the rule. No other true rules or individual targeting overrides.

Staff identity is included for association; access authorization remains server code, independent of the flag. The SDK sends synthetic context/evaluation events to the environment selected by your SDK key. Missing key fails startup; missing flag or evaluation failure returns false. Never commit an SDK key.

## Read the code

- `LaunchDarklyConfig.java`: creates the single SDK client from the environment variable.
- `InvoiceEligibility.java`: builds the user/branch/gstin context and evaluates `upload-invoice`.
- `App.java`: synthetic staff and bookings, session handling, selection validation and HTTP endpoints. Both the booking response and upload endpoint use the same eligibility check.

## HTTP verification

With the app running and your flag configured exactly as above:

```sh
python3 scripts/http-check.py
# Alternate port: BASE_URL=http://127.0.0.1:18080 python3 scripts/http-check.py
```

Checks positive upload, all branch/registration combinations, missing selection, switching eligibility off, upload recheck with forged eligibility/GSTIN fields, unknown staff, unauthenticated access, unauthorized branch, booking ownership, booking branch restrictions, invalid consignee, missing booking and selection reset after re-login. The positive cases depend on your flag configuration. The connected flag path has not been verified with a live SDK key.

Official references: [Java server SDK](https://launchdarkly.com/docs/sdk/server-side/java), [context configuration](https://launchdarkly.com/docs/sdk/features/context-config#java).
