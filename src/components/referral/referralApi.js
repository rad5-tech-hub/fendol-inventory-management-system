import axios from 'axios';

const RAW_BASE = (import.meta.env.VITE_REFERRAL_API_URL || '').replace(/\/+$/, '');
const BASE_URL = import.meta.env.DEV && !RAW_BASE ? '/referral-api' : (RAW_BASE || 'https://57l1rs8m-3000.eun1.devtunnels.ms');
const SERVICE_KEY = (import.meta.env.VITE_REFERRAL_SERVICE_KEY || '').trim();

const referralHttp = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

function serviceHeaders() {
  return SERVICE_KEY ? { 'X-Service-Key': SERVICE_KEY } : {};
}

export function isServiceKeyConfigured() {
  return Boolean(SERVICE_KEY);
}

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

// Public: Validate referral code (non-blocking)
export async function validateReferralCode(referralCode) {
  const code = (referralCode || '').trim();
  if (!code) return { valid: false };
  try {
    const { data } = await referralHttp.get(`/api/referrals/validate/${encodeURIComponent(code)}`);
    return data;
  } catch {
    return { valid: false };
  }
}

// Dev / Admin: List registered agents
export async function listAgents() {
  const { data } = await referralHttp.get('/api/agents');
  if (Array.isArray(data)) return data;
  return data?.agents || data?.data || [];
}

// Internal: Record a referral (in_store or online)
export async function recordReferral(payload) {
  if (!SERVICE_KEY) {
    return { recorded: false, reason: 'SERVICE_KEY_NOT_CONFIGURED' };
  }
  const { data } = await referralHttp.post('/api/internal/referrals', payload, {
    headers: serviceHeaders(),
  });
  return data;
}

// Internal: List referrals with filters & pagination
export async function listReferrals({ status, agentId, page = 1, limit = 50 } = {}) {
  const params = { page, limit };
  if (status && status !== 'all') params.status = status;
  if (agentId) params.agentId = agentId;
  const { data } = await referralHttp.get('/api/internal/referrals', {
    params,
    headers: serviceHeaders(),
  });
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

// Internal: Pay out confirmed referrals (all-or-nothing)
export async function payoutReferrals({ referralIds, payoutReference, paidBy }) {
  const { data } = await referralHttp.post(
    '/api/internal/referrals/payouts',
    { referralIds, payoutReference, paidBy },
    { headers: serviceHeaders() }
  );
  return data;
}

// Internal: Cancel a pending or confirmed referral
export async function cancelReferral(id, { reason, cancelledBy }) {
  const { data } = await referralHttp.post(
    `/api/internal/referrals/${encodeURIComponent(id)}/cancel`,
    { reason, cancelledBy },
    { headers: serviceHeaders() }
  );
  return data;
}

// Internal: Commission settings CRUD
export async function getCommissionSettings() {
  const { data } = await referralHttp.get('/api/internal/commission-settings', {
    headers: serviceHeaders(),
  });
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
  const { data } = await referralHttp.post('/api/internal/commission-settings', payload, {
    headers: serviceHeaders(),
  });
  return data;
}

export async function updateCommissionSetting(id, { rate, updatedBy }) {
  const { data } = await referralHttp.put(
    `/api/internal/commission-settings/${encodeURIComponent(id)}`,
    { rate: Number(rate), updatedBy },
    { headers: serviceHeaders() }
  );
  return data;
}

export async function deleteCommissionSetting(id) {
  const { data } = await referralHttp.delete(
    `/api/internal/commission-settings/${encodeURIComponent(id)}`,
    { headers: serviceHeaders() }
  );
  return data;
}
