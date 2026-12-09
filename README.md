# Safexpress invoice upload: backend PoC

Synthetic local demonstration, separate from the TnD migration. Spring Boot 3.4.13, Java 17+, LaunchDarkly Java server SDK 7.19.2. No live project changes are made by this project.

## Run

```sh
git clone https://github.com/nvhoanganh/safexpress-invoice-demo.git
cd safexpress-invoice-demo
# macOS with Homebrew Java 17 (otherwise use your Java 17+ installation):
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
export PATH="$JAVA_HOME/bin:$PATH"
./mvnw package
java -jar target/safexpress-invoice-demo-1.0.0.jar
```

The small Maven launcher downloads Maven 3.9.9 from Maven Central into a temporary cache and verifies its published SHA-512 checksum. Initial build requires internet for dependencies. Default `LD_MODE=local` uses the real SDK with bundled `flags.json`, no credentials, no LaunchDarkly connection and no analytics transmission. After dependencies are cached the app itself can run offline. Bound to **127.0.0.1:8080**; set `PORT` to change it.

## Show the flow

Use a dedicated cookie jar (contains the demo session):

```sh
curl -s -c /tmp/safexpress.cookies -H 'Content-Type: application/json' \
  -d '{"userId":"staff-a"}' http://127.0.0.1:8080/session
curl -s -b /tmp/safexpress.cookies http://127.0.0.1:8080/bookings/booking-a
# No consignee: canUploadInvoice=false
curl -s -b /tmp/safexpress.cookies -X PUT -H 'Content-Type: application/json' \
  -d '{"consigneeId":"consignee-a"}' http://127.0.0.1:8080/bookings/booking-a/consignee
# Eligible branch-a + consignee-a: canUploadInvoice=true
curl -s -b /tmp/safexpress.cookies -X POST http://127.0.0.1:8080/bookings/booking-a/invoice
curl -s -b /tmp/safexpress.cookies -X PUT -H 'Content-Type: application/json' \
  -d '{"branchId":"branch-b"}' http://127.0.0.1:8080/session/branch
curl -s -b /tmp/safexpress.cookies http://127.0.0.1:8080/bookings/booking-a
# canUploadInvoice=false: UI would hide the upload option after fetching this response
curl -i -b /tmp/safexpress.cookies -X POST http://127.0.0.1:8080/bookings/booking-a/invoice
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

1. Segment `eligible-branch`: include branch-kind key `branch-a` (fixture models this using a key rule).
2. Segment `eligible-gstin`: include gstin-kind key `reg-opaque-a`.
3. **One flag rule with two AND clauses**: branch context is in `eligible-branch` **AND** gstin context is in `eligible-gstin`; serve true.
4. Default/fallthrough false; off variation false. Enable targeting to exercise the rule. No other true rules or individual targeting overrides.

The bundled local file uses these same two segments and one AND rule. Staff identity is included for association; access authorization remains server code, independent of the flag.

## Real SDK path (optional)

```sh
export LD_MODE=real
# Supply a TEST environment SDK key using your normal secret mechanism:
read -s LAUNCHDARKLY_SDK_KEY; export LAUNCHDARKLY_SDK_KEY; echo
java -jar target/safexpress-invoice-demo-1.0.0.jar
```

Never commit the key. Real mode connects to LaunchDarkly and sends synthetic context/evaluation events; use only a test environment with the rule above. Missing key fails startup. SDK initialization failure, missing flag or evaluation error returns the false fallback. No live environment was used to verify this path.

## HTTP verification

With the app running in default local mode:

```sh
python3 scripts/http-check.py
# Alternate port: BASE_URL=http://127.0.0.1:18080 python3 scripts/http-check.py
```

Checks positive upload, all branch/registration combinations, missing selection, switching eligibility off, upload recheck with forged eligibility/GSTIN fields, unknown staff, unauthenticated access, unauthorized branch, booking ownership, booking branch restrictions, invalid consignee, missing booking and selection reset after re-login. These are real HTTP checks against the SDK-backed local fixture.

Official references: [Java server SDK](https://launchdarkly.com/docs/sdk/server-side/java), [context configuration](https://launchdarkly.com/docs/sdk/features/context-config#java).
