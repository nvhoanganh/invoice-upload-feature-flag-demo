package demo;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.launchdarkly.sdk.EvaluationDetail;
import com.launchdarkly.sdk.LDContext;
import com.launchdarkly.sdk.json.JsonSerialization;
import com.launchdarkly.sdk.server.LDClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class InvoiceEligibilityService {
  private final LDClient client;
  private final ObjectMapper json;

  public InvoiceEligibilityService(LDClient client, ObjectMapper json) {
    this.client = client;
    this.json = json;
  }

  public record InvoiceEligibility(boolean canUploadInvoice, JsonNode reason) {}

  public InvoiceEligibility canUploadInvoice(
      String userId, String branchId, String consigneeGstin, String consignerGstin)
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

  private static void requireValue(String name, String value) {
    if (value.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, name + " must not be blank");
    }
  }
}
