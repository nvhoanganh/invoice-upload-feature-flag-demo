package demo;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.launchdarkly.sdk.EvaluationDetail;
import com.launchdarkly.sdk.EvaluationReason;
import com.launchdarkly.sdk.server.LDClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** Real embedded HTTP server; only LaunchDarkly is mocked, so no credentials are required. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ScanHttpTest {
  @Autowired TestRestTemplate http;
  @MockitoBean LDClient client;

  @Test
  void scanContractOverHttpAllowsThenRejectsAFreshDecision() {
    when(client.boolVariationDetail(eq("upload-invoice"), any(), eq(false)))
        .thenReturn(EvaluationDetail.fromValue(true, 1, EvaluationReason.ruleMatch(0, "rule-a")))
        .thenReturn(EvaluationDetail.fromValue(false, 0, EvaluationReason.off()));
    HttpHeaders headers = new HttpHeaders();
    headers.set("userID", "user-123");
    headers.set("BranchID", "branch-a");
    String path = "/ScanInvoice?consigneeGstIN=reg-consignee-a&consignerGstIN=reg-consigner-a";
    var request = new HttpEntity<Void>(headers);
    var first = http.exchange(path, HttpMethod.POST, request, JsonNode.class);
    assertEquals(HttpStatus.OK, first.getStatusCode());
    assertTrue(first.getBody().path("accepted").asBoolean());
    assertEquals("RULE_MATCH", first.getBody().path("reason").path("kind").asText());
    assertNull(first.getHeaders().getFirst(HttpHeaders.SET_COOKIE));
    var second = http.exchange(path, HttpMethod.POST, request, JsonNode.class);
    assertEquals(HttpStatus.FORBIDDEN, second.getStatusCode());
    assertFalse(second.getBody().path("accepted").asBoolean());
    assertEquals("OFF", second.getBody().path("reason").path("kind").asText());
    verify(client, times(2)).boolVariationDetail(eq("upload-invoice"), any(), eq(false));
  }
}
