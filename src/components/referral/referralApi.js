import Api from '../shared/api/apiLink';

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

// Validate referral code (non-blocking)
export async function validateReferralCode(referralCode) {
  const code = (referralCode || '').trim();
  if (!code) return { valid: false };
  try {
    const { data } = await Api.get(`/referrals/validate/${encodeURIComponent(code)}`);
    return data?.data ?? data;
  } catch {
    return { valid: false };
  }
}

// List registered agents
export async function listAgents() {
  const { data } = await Api.get('/agents');
  if (Array.isArray(data)) return data;
  return data?.agents || data?.data || [];
}

// List referrals with filters & pagination
export async function listReferrals({ status, agentId, page = 1, limit = 50 } = {}) {
  const params = { page, limit };
  if (status && status !== 'all') params.status = status;
  if (agentId) params.agentId = agentId;
  const { data } = await Api.get('/referrals', { params });
  const items = Array.isArray(data)
    ? data
    : data?.referrals || data?.data || data?.items || [];
  return {
    items,
    total: data?.total ?? data?.pagination?.total ?? items.length,
    page: data?.page ?? data?.pagination?.page ?? page,
    limit: data?.limit ?? data?.pagination?.limit ?? limit,
    raw: data,
  };
}

// Pay out confirmed referrals
export async function payoutReferrals({ referralIds, payoutReference, paidBy }) {
  const { data } = await Api.post('/referrals/payouts', {
    referralIds,
    payoutReference,
    paidBy,
  });
  return data;
}

// Cancel a pending or confirmed referral
export async function cancelReferral(id, { reason, cancelledBy }) {
  const { data } = await Api.post(`/referrals/${encodeURIComponent(id)}/cancel`, {
    reason,
    cancelledBy,
  });
  return data;
}

// Commission settings CRUD
export async function getCommissionSettings() {
  const { data } = await Api.get('/commission-settings');
  const rows = Array.isArray(data)
    ? data
    : data?.settings || data?.data || data?.rows || [];
  return {
    rows,
    nextPurchase: data?.nextPurchase ?? null,
    canAdd: data?.canAdd ?? !rows.some((r) => r.isSubsequent),
  };
}

export async function addCommissionSetting({ rate, isSubsequent = false, updatedBy }) {
  const payload = { rate: Number(rate), updatedBy };
  if (isSubsequent) payload.isSubsequent = true;
  const { data } = await Api.post('/commission-settings', payload);
  return data;
}

export async function updateCommissionSetting(id, { rate, updatedBy }) {
  const { data } = await Api.put(`/commission-settings/${encodeURIComponent(id)}`, {
    rate: Number(rate),
    updatedBy,
  });
  return data;
}

export async function deleteCommissionSetting(id) {
  const { data } = await Api.delete(`/commission-settings/${encodeURIComponent(id)}`);
  return data;
}
