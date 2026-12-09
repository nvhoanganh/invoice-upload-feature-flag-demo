package demo;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.launchdarkly.sdk.EvaluationDetail;
import com.launchdarkly.sdk.LDContext;
import com.launchdarkly.sdk.json.JsonSerialization;
import com.launchdarkly.sdk.server.LDClient;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@SpringBootApplication
@RestController
public class App {
  private final LDClient client;
  private final ObjectMapper json;

  public App(LDClient client, ObjectMapper json) {
    this.client = client;
    this.json = json;
  }

  public static void main(String[] args) {
    SpringApplication.run(App.class, args);
  }

  public record InvoiceEligibility(boolean canUploadInvoice, JsonNode reason) {}

  /** Standalone eligibility example: caller supplies both registration keys explicitly. */
  @GetMapping("/CanUploadInvoice")
  public InvoiceEligibility canUploadInvoice(
      @RequestHeader("userID") String userId,
      @RequestHeader("BranchID") String branchId,
      @RequestParam("consigneeGstIN") String consigneeGstin,
      @RequestParam("consignerGstIN") String consignerGstin)
      throws JsonProcessingException {
    requireValue("userID", userId);
    requireValue("BranchID", branchId);
    requireValue("consigneeGstIN", consigneeGstin);
    requireValue("consignerGstIN", consignerGstin);

    // Separate context kinds preserve which registration belongs to which party.
    // "gstin" is the consignee kind used by the branch + consignee eligibility rule.
    LDContext context =
        LDContext.multiBuilder()
            .add(LDContext.builder(userId).kind("user").build())
            .add(LDContext.builder(branchId).kind("branch").build())
            .add(LDContext.builder(consigneeGstin).kind("gstin").build())
            .add(LDContext.builder(consignerGstin).kind("consignerGstin").build())
            .build();

    EvaluationDetail<Boolean> detail = client.boolVariationDetail("upload-invoice", context, false);

    // Preserve the SDK's structured reason, including rule IDs or error kinds when present.
    JsonNode reason = json.readTree(JsonSerialization.serialize(detail.getReason()));
    return new InvoiceEligibility(detail.getValue(), reason);
  }

  // Synthetic stored consignments: the browser supplies an ID, never authoritative GSTINs.
  // Replace this lookup with your booking/consignment repository in an integrated application.
  private record Consignment(String consigneeGstin, String consignerGstin) {}

  private static final Map<String, Consignment> CONSIGNMENTS =
      Map.of(
          "consignment-a", new Consignment("reg-consignee-a", "reg-consigner-a"),
          "consignment-b", new Consignment("reg-consignee-b", "reg-consigner-a"),
          "consignment-c", new Consignment("reg-consignee-c", "reg-consigner-b"));

  public record ScanResult(boolean accepted, JsonNode reason) {}

  /** Final server check when the user clicks Scan Invoice. No client flag result is trusted. */
  @PostMapping("/ScanInvoice")
  public ResponseEntity<ScanResult> scanInvoice(
      @RequestHeader("userID") String userId,
      @RequestHeader("BranchID") String branchId,
      @RequestParam("consignmentID") String consignmentId)
      throws JsonProcessingException {
    requireValue("consignmentID", consignmentId);
    Consignment consignment = CONSIGNMENTS.get(consignmentId);
    if (consignment == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown consignmentID");
    }

    // Re-evaluate now: the client may have a stale true value or a modified UI.
    InvoiceEligibility decision =
        canUploadInvoice(
            userId, branchId, consignment.consigneeGstin(), consignment.consignerGstin());
    if ("ERROR".equals(decision.reason().path("kind").asText())) {
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
          .body(new ScanResult(false, decision.reason()));
    }
    if (!decision.canUploadInvoice()) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN)
          .body(new ScanResult(false, decision.reason()));
    }
    // Simulated acceptance only. A real scanning/upload operation would begin here.
    return ResponseEntity.ok(new ScanResult(true, decision.reason()));
  }

  private static void requireValue(String name, String value) {
    if (value.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, name + " must not be blank");
    }
  }
}
