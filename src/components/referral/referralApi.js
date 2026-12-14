import { ApiV2 } from '../shared/api/apiLink';

export function formatNgn(amount) {
  const n = Number(amount) || 0;
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function extractReferralError(err, fallback = 'Request failed') {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

// Admin > Referral codes: Validate referral code (informational, non-blocking)
export async function validateReferralCode(referralCode) {
  const code = (referralCode || '').trim();
  if (!code) return { valid: false };
  try {
    const { data } = await ApiV2.get(`/v2/referrals/validate/${encodeURIComponent(code)}`);
    return data?.data ?? data;
  } catch {
    return { valid: false };
  }
}

// Admin > Referrals: List referrals with filters & pagination
export async function listReferrals({ status, agentId, page = 1, limit = 50 } = {}) {
  const params = { page, limit };
  if (status && status !== 'all') params.status = status;
  if (agentId) params.agentId = agentId;
  const { data } = await ApiV2.get('/v2/referrals', { params });
  const payload = data?.data && !Array.isArray(data.data) ? data.data : data;
  const items = Array.isArray(payload)
    ? payload
    : payload?.referrals || payload?.items || (Array.isArray(data?.data) ? data.data : []);
  return {
    items,
    total: payload?.total ?? payload?.pagination?.total ?? items.length,
    page: payload?.page ?? payload?.pagination?.page ?? page,
    limit: payload?.limit ?? payload?.pagination?.limit ?? limit,
    raw: data,
  };
}

// Admin > Referrals: Cancel a pending or confirmed referral
export async function cancelReferral(referralId, { reason }) {
  const { data } = await ApiV2.post(`/v2/referrals/${encodeURIComponent(referralId)}/cancel`, {
    reason,
  });
  return data;
}

// Admin > Referrals: Retry unsent referrals
export async function retryUnsentReferrals() {
  const { data } = await ApiV2.post('/v2/referrals/retry');
  return data;
}

// Admin > Commission settings: Get all tiers
export async function getCommissionSettings() {
  const { data } = await ApiV2.get('/v2/referrals/commission-settings');
  const payload = data?.data && !Array.isArray(data.data) ? data.data : data;
  const rows = Array.isArray(payload)
    ? payload
    : payload?.settings || payload?.rows || (Array.isArray(data?.data) ? data.data : []);
  return {
    rows,
    nextPurchase: payload?.nextPurchase ?? null,
    canAdd: payload?.canAdd ?? !rows.some((r) => r.isSubsequent),
  };
}

// Admin > Commission settings: Add next purchase or subsequent tier
export async function addCommissionSetting({ rate, isSubsequent = false }) {
  const payload = { rate: Number(rate) };
  if (isSubsequent) payload.isSubsequent = true;
  const { data } = await ApiV2.post('/v2/referrals/commission-settings', payload);
  return data;
}

// Admin > Commission settings: Update tier rate
export async function updateCommissionSetting(commissionId, { rate }) {
  const { data } = await ApiV2.put(
    `/v2/referrals/commission-settings/${encodeURIComponent(commissionId)}`,
    { rate: Number(rate) }
  );
  return data;
}

// Admin > Commission settings: Remove last tier
export async function deleteCommissionSetting(commissionId) {
  const { data } = await ApiV2.delete(
    `/v2/referrals/commission-settings/${encodeURIComponent(commissionId)}`
  );
  return data;
}

// Admin > Withdrawals: List withdrawal requests
export async function listWithdrawals({ status, agentId, page = 1, limit = 50 } = {}) {
  const params = { page, limit };
  if (status && status !== 'all') params.status = status;
  if (agentId) params.agentId = agentId;
  const { data } = await ApiV2.get('/v2/referrals/withdrawals', { params });
  const payload = data?.data && !Array.isArray(data.data) ? data.data : data;
  const items = Array.isArray(payload)
    ? payload
    : payload?.withdrawals || payload?.items || (Array.isArray(data?.data) ? data.data : []);
  return {
    items,
    total: payload?.total ?? payload?.pagination?.total ?? items.length,
    page: payload?.page ?? payload?.pagination?.page ?? page,
    limit: payload?.limit ?? payload?.pagination?.limit ?? limit,
    raw: data,
  };
}

// Admin > Withdrawals: Approve pending withdrawal
export async function approveWithdrawal(withdrawalId) {
  const { data } = await ApiV2.post(
    `/v2/referrals/withdrawals/${encodeURIComponent(withdrawalId)}/approve`
  );
  return data;
}

// Admin > Withdrawals: Decline pending or approved withdrawal
export async function declineWithdrawal(withdrawalId, { reason }) {
  const { data } = await ApiV2.post(
    `/v2/referrals/withdrawals/${encodeURIComponent(withdrawalId)}/decline`,
    { reason }
  );
  return data;
}

// Admin > Withdrawals: Mark approved withdrawal as paid
export async function markWithdrawalPaid(withdrawalId, { payoutReference } = {}) {
  const body = payoutReference?.trim() ? { payoutReference: payoutReference.trim() } : {};
  const { data } = await ApiV2.post(
    `/v2/referrals/withdrawals/${encodeURIComponent(withdrawalId)}/pay`,
    body
  );
  return data;
}

// Admin > Withdrawal schedule: Get active schedule + preview
export async function getWithdrawalSettings() {
  const { data } = await ApiV2.get('/v2/referrals/withdrawal-settings');
  return data?.data ?? data;
}

// Admin > Withdrawal schedule: Save schedule
export async function saveWithdrawalSettings(payload) {
  const { data } = await ApiV2.put('/v2/referrals/withdrawal-settings', payload);
  return data?.data ?? data;
}

// Admin > Withdrawal schedule: History
export async function getWithdrawalSettingsHistory() {
  const { data } = await ApiV2.get('/v2/referrals/withdrawal-settings/history');
  return data?.data ?? data;
}
