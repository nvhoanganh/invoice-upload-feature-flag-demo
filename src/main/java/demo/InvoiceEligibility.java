package demo;

import com.launchdarkly.sdk.LDContext;
import com.launchdarkly.sdk.server.LDClient;
import org.springframework.stereotype.Service;

@Service
public class InvoiceEligibility {
  private final LDClient client;

  public InvoiceEligibility(LDClient client) {
    this.client = client;
  }

  public boolean canUpload(String userId, String branchId, String registrationKey) {
    if (registrationKey == null || registrationKey.isBlank()) {
      return false;
    }

    // Registration belongs to the selected consignee, resolved by the server.
    LDContext context =
        LDContext.multiBuilder()
            .add(LDContext.builder(userId).kind("user").build())
            .add(LDContext.builder(branchId).kind("branch").build())
            .add(LDContext.builder(registrationKey).kind("gstin").build())
            .build();

    // Reads your LaunchDarkly flag; missing flags and evaluation errors default to false.
    return client.boolVariation("upload-invoice", context, false);
  }
}
