package demo;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import demo.InvoiceEligibilityService.InvoiceEligibility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class App {
  private static final Logger log = LoggerFactory.getLogger(App.class);

  private final InvoiceEligibilityService eligibility;

  public App(InvoiceEligibilityService eligibility) {
    this.eligibility = eligibility;
  }

  public static void main(String[] args) {
    SpringApplication.run(App.class, args);
  }

  /** Standalone eligibility example: caller supplies both registration keys explicitly. */
  @GetMapping("/CanUploadInvoice")
  public InvoiceEligibility getInvoiceEligibility(
      @RequestHeader("userID") String userId,
      @RequestHeader("BranchID") String branchId,
      @RequestParam("consigneeGstIN") String consigneeGstin,
      @RequestParam("consignerGstIN") String consignerGstin)
      throws JsonProcessingException {
    InvoiceEligibility decision =
        eligibility.canUploadInvoice(userId, branchId, consigneeGstin, consignerGstin);
    log.info("GET /CanUploadInvoice canUploadInvoice={} reason={}",
        decision.canUploadInvoice(), decision.reason());
    return decision;
  }

  public record ScanResult(boolean accepted, JsonNode reason) {}

  /** Final server check when the user clicks Scan Invoice. No client flag result is trusted. */
  @PostMapping("/ScanInvoice")
  public ResponseEntity<ScanResult> scanInvoice(
      @RequestHeader("userID") String userId,
      @RequestHeader("BranchID") String branchId,
      @RequestParam("consigneeGstIN") String consigneeGstin,
      @RequestParam("consignerGstIN") String consignerGstin)
      throws JsonProcessingException {
    InvoiceEligibility decision =
        eligibility.canUploadInvoice(userId, branchId, consigneeGstin, consignerGstin);
    String reasonKind = decision.reason().path("kind").asText();
    if ("ERROR".equals(reasonKind)) {
      log.warn("POST /ScanInvoice status=503 accepted=false reason={}", decision.reason());
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
          .body(new ScanResult(false, decision.reason()));
    }

    boolean accepted = decision.canUploadInvoice() && !"FALLTHROUGH".equals(reasonKind);
    HttpStatus status = accepted ? HttpStatus.OK : HttpStatus.FORBIDDEN;
    log.info("POST /ScanInvoice status={} accepted={} reason={}",
        status.value(), accepted, decision.reason());
    // Simulated acceptance only. A real scanning/upload operation would begin here.
    return ResponseEntity.status(status).body(new ScanResult(accepted, decision.reason()));
  }
}
