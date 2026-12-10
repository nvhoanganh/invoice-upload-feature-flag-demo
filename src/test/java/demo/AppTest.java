package demo;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.launchdarkly.sdk.EvaluationDetail;
import com.launchdarkly.sdk.EvaluationReason;
import com.launchdarkly.sdk.LDContext;
import com.launchdarkly.sdk.server.LDClient;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(App.class)
@Import(InvoiceEligibilityService.class)
class AppTest {
  @Autowired MockMvc http;
  @MockitoBean LDClient client;

  private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request() {
    return get("/CanUploadInvoice")
        .header("userID", "user-123")
        .header("BranchID", "branch-a")
        .param("consigneeGstIN", "reg-consignee-a")
        .param("consignerGstIN", "reg-consigner-a");
  }

  @Test
  void returnsRuleMatchAndMapsBothParties() throws Exception {
    when(client.boolVariationDetail(eq("upload-invoice"), any(), eq(false)))
        .thenReturn(EvaluationDetail.fromValue(true, 1, EvaluationReason.ruleMatch(0, "rule-a")));
    http.perform(request())
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.canUploadInvoice").value(true))
        .andExpect(jsonPath("$.reason.kind").value("RULE_MATCH"))
        .andExpect(jsonPath("$.reason.ruleId").value("rule-a"))
        .andExpect(cookie().doesNotExist("JSESSIONID"));
    ArgumentCaptor<LDContext> context = ArgumentCaptor.forClass(LDContext.class);
    verify(client).boolVariationDetail(eq("upload-invoice"), context.capture(), eq(false));
    org.junit.jupiter.api.Assertions.assertEquals(
        "user-123", context.getValue().getIndividualContext("user").getKey());
    org.junit.jupiter.api.Assertions.assertEquals(
        "branch-a", context.getValue().getIndividualContext("branch").getKey());
    org.junit.jupiter.api.Assertions.assertEquals(
        "reg-consignee-a", context.getValue().getIndividualContext("gstin").getKey());
    org.junit.jupiter.api.Assertions.assertEquals(
        "reg-consigner-a", context.getValue().getIndividualContext("consignerGstin").getKey());
  }

  @Test
  void returnsFallthroughOffAndErrorReasons() throws Exception {
    for (EvaluationReason reason :
        new EvaluationReason[] {
          EvaluationReason.fallthrough(),
          EvaluationReason.off(),
          EvaluationReason.error(EvaluationReason.ErrorKind.FLAG_NOT_FOUND)
        }) {
      when(client.boolVariationDetail(eq("upload-invoice"), any(), eq(false)))
          .thenReturn(EvaluationDetail.fromValue(false, 0, reason));
      http.perform(request())
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.canUploadInvoice").value(false))
          .andExpect(jsonPath("$.reason.kind").value(reason.getKind().name()));
    }
    http.perform(request()).andExpect(jsonPath("$.reason.errorKind").value("FLAG_NOT_FOUND"));
  }

  @Test
  void missingOrBlankInputsDoNotEvaluate() throws Exception {
    http.perform(get("/CanUploadInvoice")).andExpect(status().isBadRequest());
    http.perform(
            get("/CanUploadInvoice")
                .header("userID", "u")
                .header("BranchID", "b")
                .param("consigneeGstIN", " ")
                .param("consignerGstIN", "c"))
        .andExpect(status().isBadRequest());
    http.perform(
            get("/CanUploadInvoice")
                .header("userID", "u")
                .header("BranchID", "b")
                .param("consigneeGstIN", "g"))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(client);
  }

  @Test
  void scanUsesSubmittedRegistrationsAndRechecksEveryCall() throws Exception {
    when(client.boolVariationDetail(eq("upload-invoice"), any(), eq(false)))
        .thenReturn(EvaluationDetail.fromValue(true, 1, EvaluationReason.ruleMatch(0, "rule-a")))
        .thenReturn(EvaluationDetail.fromValue(true, 0, EvaluationReason.fallthrough()));
    var request =
        post("/ScanInvoice")
            .header("userID", "user-123")
            .header("BranchID", "branch-a")
            .param("consigneeGstIN", "reg-consignee-a")
            .param("consignerGstIN", "reg-consigner-a")
            .param("canUploadInvoice", "true");
    http.perform(request).andExpect(status().isOk()).andExpect(jsonPath("$.accepted").value(true));
    http.perform(request)
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.accepted").value(false))
        .andExpect(jsonPath("$.reason.kind").value("FALLTHROUGH"));
    ArgumentCaptor<LDContext> context = ArgumentCaptor.forClass(LDContext.class);
    verify(client, times(2))
        .boolVariationDetail(eq("upload-invoice"), context.capture(), eq(false));
    org.junit.jupiter.api.Assertions.assertEquals(
        "reg-consignee-a", context.getValue().getIndividualContext("gstin").getKey());
    org.junit.jupiter.api.Assertions.assertEquals(
        "reg-consigner-a", context.getValue().getIndividualContext("consignerGstin").getKey());
  }

  @Test
  void scanFailsClosedOnSdkError() throws Exception {
    when(client.boolVariationDetail(eq("upload-invoice"), any(), eq(false)))
        .thenReturn(
            EvaluationDetail.fromValue(
                false, -1, EvaluationReason.error(EvaluationReason.ErrorKind.CLIENT_NOT_READY)));
    http.perform(
            post("/ScanInvoice")
                .header("userID", "u")
                .header("BranchID", "b")
                .param("consigneeGstIN", "reg-consignee-a")
                .param("consignerGstIN", "reg-consigner-a"))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.accepted").value(false))
        .andExpect(jsonPath("$.reason.errorKind").value("CLIENT_NOT_READY"));
  }

  @Test
  void scanRejectsMissingIdentityAndMissingOrBlankRegistrations() throws Exception {
    http.perform(
            post("/ScanInvoice")
                .param("consigneeGstIN", "reg-consignee-a")
                .param("consignerGstIN", "reg-consigner-a"))
        .andExpect(status().isBadRequest());
    http.perform(
            post("/ScanInvoice")
                .header("userID", "u")
                .header("BranchID", "b")
                .param("consigneeGstIN", "reg-consignee-a"))
        .andExpect(status().isBadRequest());
    http.perform(
            post("/ScanInvoice")
                .header("userID", "u")
                .header("BranchID", "b")
                .param("consigneeGstIN", " ")
                .param("consignerGstIN", "reg-consigner-a"))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(client);
  }
}
