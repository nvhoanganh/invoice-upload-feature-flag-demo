/**
 * Request the server's final scan decision. Never send a client-side eligibility Boolean.
 * Vite proxies this relative URL to Spring Boot in development, avoiding CORS setup.
 */
export async function scanInvoice(userId, branchId, consigneeGstin, consignerGstin, signal) {
  const query = new URLSearchParams({
    consigneeGstIN: consigneeGstin,
    consignerGstIN: consignerGstin,
  });
  const response = await fetch(`/ScanInvoice?${query}`, {
    method: "POST",
    headers: { userID: userId, BranchID: branchId },
    signal,
  });
  const body = await response.json();
  // Only an explicit successful response can authorize the demo action.
  return {
    accepted: response.ok && body.accepted === true,
    reason: body.reason,
    error: body.message || `HTTP ${response.status}`,
  };
}
