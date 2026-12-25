import { readCustomerToken } from '../utils/customerAuth.js';

export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.errMessage || `Yêu cầu thất bại (${status}).`);
    this.status = status;
    this.errorKey = body.errorKey;
    this.errors = body.errors;
    this.details = body.details;
  }
}

function querySuffix(query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== '' && value != null) params.set(key, String(value));
  }
  return params.toString() ? `?${params}` : '';
}

async function fetchJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ.' });
  }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}

function authHeaders(token = '', hasBody = false, extra = {}) {
  const authToken = token || readCustomerToken();
  return {
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...extra,
  };
}

// Tài khoản khách hàng
export const registerAccount = payload => fetchJson('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
export const loginAccount = payload => fetchJson('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
export const getCurrentUser = (token, signal) => fetchJson('/api/auth/me', { signal, headers: authHeaders(token) });
export const updateCurrentUser = (payload, token) => fetchJson('/api/auth/me', { method: 'PATCH', headers: authHeaders(token, true), body: JSON.stringify(payload) });
export const changeUserPassword = (payload, token) => fetchJson('/api/auth/change-password', { method: 'PATCH', headers: authHeaders(token, true), body: JSON.stringify(payload) });
export const logoutAccount = token => fetchJson('/api/auth/logout', { method: 'POST', headers: authHeaders(token) });

// Cửa hàng & tìm lọc sản phẩm
export const getStoreHome = async signal => (await fetchJson('/api/store/home', { signal })).data;
export const getStoreFilters = async signal => (await fetchJson('/api/store/filters', { signal })).data;
export const listStoreProducts = (query = {}, signal) => fetchJson(`/api/store/products${querySuffix(query)}`, { signal });
export const getStoreProductDetail = async (productId, signal) => (await fetchJson(`/api/store/products/${productId}`, { signal })).data;

// Giỏ hàng (hỗ trợ cả khách vãng lai & khách đã đăng nhập)
const CART_SESSION_KEY = 'clothes_cart_session';
function getCartSessionId() {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  let existing = window.localStorage.getItem(CART_SESSION_KEY);
  if (!existing) {
    existing = (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/[^a-zA-Z0-9-]/g, '');
    window.localStorage.setItem(CART_SESSION_KEY, existing);
  }
  return existing;
}

async function cartRequest(path, options = {}, token = '') {
  const sessionId = getCartSessionId();
  const body = await fetchJson(`/api/cart${path}`, {
    ...options,
    headers: authHeaders(token, Boolean(options.body), {
      ...(sessionId ? { 'X-Cart-Session': sessionId } : {}),
      ...options.headers,
    }),
  });
  return body.data;
}

export const getCart = (token = '', signal) => cartRequest('', { signal }, token);
export const addToCart = (payload, token = '') => cartRequest('/items', { method: 'POST', body: JSON.stringify(payload) }, token);
export const updateCartItem = (variantId, SoLuong, token = '') => cartRequest(`/items/${variantId}`, { method: 'PATCH', body: JSON.stringify({ SoLuong }) }, token);
export const removeCartItem = (variantId, token = '') => cartRequest(`/items/${variantId}`, { method: 'DELETE' }, token);
export const clearCart = (token = '') => cartRequest('', { method: 'DELETE' }, token);

// Sổ địa chỉ
export const listAddresses = async (token = '', signal) => (await fetchJson('/api/addresses', { signal, headers: authHeaders(token) })).data;
export const createAddress = async (payload, token = '') => (await fetchJson('/api/addresses', { method: 'POST', headers: authHeaders(token, true), body: JSON.stringify(payload) })).data;
export const updateAddress = async (id, payload, token = '') => (await fetchJson(`/api/addresses/${id}`, { method: 'PATCH', headers: authHeaders(token, true), body: JSON.stringify(payload) })).data;
export const deleteAddress = async (id, token = '') => (await fetchJson(`/api/addresses/${id}`, { method: 'DELETE', headers: authHeaders(token) })).data;

// Đặt hàng & đơn hàng của khách
export const placeOrder = async (payload, token = '') => (await fetchJson('/api/orders', { method: 'POST', headers: authHeaders(token, true), body: JSON.stringify(payload) })).data;
export const listOrders = (query = {}, token = '', signal) => fetchJson(`/api/orders${querySuffix(query)}`, { signal, headers: authHeaders(token) });
export const getOrderDetail = async (id, token = '', signal) => (await fetchJson(`/api/orders/${id}`, { signal, headers: authHeaders(token) })).data;
export const cancelOrder = async (id, LyDo, token = '') => (await fetchJson(`/api/orders/${id}/cancel`, { method: 'POST', headers: authHeaders(token, true), body: JSON.stringify({ LyDo }) })).data;
export const getOrderTracking = async (orderId, token = '', signal) => (await fetchJson(`/api/orders/${orderId}/tracking`, { signal, headers: authHeaders(token) })).data;

// Thanh toán & Giao hàng GHN cho khách
export const getBankTransferConfig = async signal => (await fetchJson('/api/payments/bank-transfer/config', { signal })).data;
export const getShippingConfig = async signal => (await fetchJson('/api/shipping/config', { signal })).data;
export const getGhnProvinces = async signal => (await fetchJson('/api/shipping/provinces', { signal })).data;
export const getGhnDistricts = async (provinceId, signal) => (await fetchJson(`/api/shipping/districts?provinceId=${encodeURIComponent(provinceId)}`, { signal })).data;
export const getGhnWards = async (districtId, signal) => (await fetchJson(`/api/shipping/wards?districtId=${encodeURIComponent(districtId)}`, { signal })).data;
export const calculateShippingFee = async (payload, signal) => (await fetchJson('/api/shipping/fee', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal })).data;
