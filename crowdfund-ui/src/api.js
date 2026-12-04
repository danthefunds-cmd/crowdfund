// Same address as the site by default (Laravel serves both; `npm run dev` proxies /api).
// Set VITE_API_URL only to use an API on another address.
const API_URL = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { token, ...options } = {}) {
  const isForm = options.body instanceof FormData;
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        // For FormData the browser sets multipart Content-Type (with boundary) itself.
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    // Laravel validation errors: { message, errors: { field: [msg] } }
    const fieldErrors = body?.errors ? Object.values(body.errors).flat() : [];
    throw new ApiError(
      fieldErrors.join(' ') || body?.message || `Request failed (${res.status})`,
      res.status,
    );
  }

  return body;
}

const post = (path, data, opts = {}) =>
  request(path, {
    ...opts,
    method: 'POST',
    body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
  });

// Public
export const getCampaigns = () => request('/campaigns');
export const getCampaign = (id, token) => request(`/campaigns/${encodeURIComponent(id)}`, { token });
export const getPaymentMethods = () => request('/payment-methods');
export const getStats = () => request('/stats');
export const createCampaign = (formData, token) => post('/campaigns', formData, { token });
export const donate = (campaignId, donation, token) => post(`/campaigns/${campaignId}/donations`, donation, { token });
/** Pay online with Modem Pay (test mode): returns the donation and the checkout link. */
export const donateOnline = (campaignId, data, token) =>
  post(`/campaigns/${campaignId}/donations/online`, data, { token });

// User accounts
export const register = (data) => post('/auth/register', data);
export const login = (email, password) => post('/auth/login', { email, password });
export const me = (token) => request('/auth/me', { token });
export const logout = (token) => post('/auth/logout', null, { token });
export const reportFund = (token, fundId, data) => post(`/campaigns/${fundId}/reports`, data, { token });
export const getAccount = (token) => request('/account', { token });
export const getMyFunds = (token) => request('/account/funds', { token });
export const saveProfile = (token, profile) =>
  request('/account/profile', { token, method: 'PUT', body: JSON.stringify(profile) });
export const savePaymentNumbers = (token, numbers) =>
  request('/account/payment-numbers', { token, method: 'PUT', body: JSON.stringify(numbers) });
export const getMyDonations = (token) => request('/account/donations', { token });
export const getIncomingDonations = (token, status = 'pending') =>
  request(`/account/incoming-donations?status=${encodeURIComponent(status)}`, { token });
export const reviewIncomingDonation = (token, id, action, note) =>
  post(`/account/incoming-donations/${id}/${action}`, note ? { note } : null, { token });

/** A payment screenshot (private: needs the login token), as a temporary object URL for <img>. */
export async function getScreenshotUrl(token, donationId) {
  let res;
  try {
    res = await fetch(`${API_URL}/donations/${donationId}/screenshot`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  if (!res.ok) throw new ApiError(res.status === 404 ? 'Screenshot not found.' : `Request failed (${res.status})`, res.status);
  return URL.createObjectURL(await res.blob());
}

// Admin
export const adminLogin = (email, password) => post('/admin/login', { email, password });
export const adminLogout = (token) => post('/admin/logout', null, { token });
export const adminDonations = (token, status) =>
  request(`/admin/donations?status=${encodeURIComponent(status)}`, { token });
export const adminReview = (token, id, action, note) =>
  post(`/admin/donations/${id}/${action}`, note ? { note } : null, { token });
export const adminTips = (token, status) => request(`/admin/tips?status=${encodeURIComponent(status)}`, { token });
export const adminReviewTip = (token, id, action) => post(`/admin/tips/${id}/${action}`, null, { token });
export const adminReports = (token, status) =>
  request(`/admin/reports?status=${encodeURIComponent(status)}`, { token });
export const adminReportAction = (token, id, action) => post(`/admin/reports/${id}/${action}`, null, { token });
export const adminUnhideFund = (token, fundId) => post(`/admin/campaigns/${fundId}/unhide`, null, { token });
/** Online money per fund (collected, paid out, balance) and simulated payouts. */
export const adminPayouts = (token) => request('/admin/payouts', { token });
export const adminRecordPayout = (token, fundId, amount, note) =>
  post(`/admin/funds/${fundId}/payouts`, { amount, note: note || null }, { token });

// Admin dashboard
const qs = (params) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
  return q.toString() ? `?${q}` : '';
};
export const adminOverview = (token) => request('/admin/overview', { token });
export const adminUsers = (token, params) => request(`/admin/users${qs(params)}`, { token });
export const adminUser = (token, id) => request(`/admin/users/${id}`, { token });
export const adminSetSuspended = (token, id, suspend) =>
  post(`/admin/users/${id}/${suspend ? 'suspend' : 'unsuspend'}`, null, { token });
export const adminFunds = (token, params) => request(`/admin/funds${qs(params)}`, { token });
export const adminFundAction = (token, id, action) => post(`/admin/funds/${id}/${action}`, null, { token });
export const adminDonationList = (token, params) => request(`/admin/donations${qs(params)}`, { token });
