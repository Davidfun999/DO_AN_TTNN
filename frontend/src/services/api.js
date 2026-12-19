import { multipartPayload, validateFiles } from '../utils/resources.js';

export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.errorKey === 'STALE_VERSION' ? 'Dữ liệu đã thay đổi. Hãy tải lại bản mới trước khi tiếp tục.' : body.errMessage || `Yêu cầu thất bại (${status}).`);
    this.status = status;
    this.errorKey = body.errorKey;
    this.errors = body.errors;
    this.details = body.details;
  }
}
export async function request(path, options = {}) {
  let response;
  const multipart = options.body instanceof FormData;
  const token = typeof window !== 'undefined'
    ? (window.localStorage?.getItem('clothes_auth_token') || window.sessionStorage?.getItem('clothes_auth_token') || '')
    : '';
  try {
    response = await fetch(`/api/admin${path}`, {
      ...options,
      headers: {
        ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try { body = await response.json(); } catch { throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ. Kiểm tra backend và cấu hình kết nối.' }); }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}
export function resourcePath(resource, productId) {
  if (['images', 'variants'].includes(resource)) {
    if (!/^\d+$/.test(String(productId)) || Number(productId) < 1) throw new Error('Hãy chọn sản phẩm trước.');
    return `products/${productId}/${resource}`;
  }
  return resource;
}
export function listRecords(resource, query = {}, signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== '' && value != null) params.set(key, String(value));
  return request(`/${resource}?${params}`, { signal });
}
export async function listAll(resource, signal, query = {}) {
  const rows = [];
  let page = 1;
  let result;
  do {
    result = await listRecords(resource, { ...query, page, limit: 100 }, signal);
    rows.push(...result.data);
    page += 1;
  } while (page <= result.meta.totalPages);
  return rows;
}
export const getRecord = (resource, id, signal) => request(`/${resource}/${id}`, { signal });
export const saveRecord = (resource, id, data, action = '') => request(`/${resource}${id == null ? '' : `/${id}`}${action ? `/${action}` : ''}`, {
  method: id == null ? 'POST' : 'PATCH', body: data instanceof FormData ? data : JSON.stringify(data),
});
export const deleteRecord = (resource, id, version) => request(`/${resource}/${id}${version == null ? '' : `?PhienBan=${encodeURIComponent(version)}`}`, { method: 'DELETE' });
export async function uploadProductImage(productId, file) {
  validateFiles(file ? [file] : [], true);
  const result = await saveRecord(resourcePath('images', productId), null, multipartPayload({}, [file]));
  return result.data.Anhs[0];
}
export const categoryTree = signal => request('/categories/tree', { signal });
export const orderSizes = items => request('/sizes/order', { method: 'PATCH', body: JSON.stringify({ items }) });
export async function getNextProductCode(categoryId) {
  const suffix = categoryId ? `?MaDanhMuc=${encodeURIComponent(categoryId)}` : '';
  const result = await request(`/products/next-code${suffix}`);
  return result.data.MaHang;
}

async function authRequest(path, options = {}, token = '') {
  let response;
  try {
    response = await fetch(`/api/auth${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try { body = await response.json(); } catch { throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ.' }); }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}

export const registerAccount = payload => authRequest('/register', { method: 'POST', body: JSON.stringify(payload) });
export const loginAccount = payload => authRequest('/login', { method: 'POST', body: JSON.stringify(payload) });
export const getCurrentUser = (token, signal) => authRequest('/me', { signal }, token);
export const updateCurrentUser = (payload, token) => authRequest('/me', { method: 'PATCH', body: JSON.stringify(payload) }, token);
export const changeUserPassword = (payload, token) => authRequest('/change-password', { method: 'PATCH', body: JSON.stringify(payload) }, token);
export const logoutAccount = token => authRequest('/logout', { method: 'POST' }, token);

async function storeRequest(path, signal) {
  let response;
  try {
    response = await fetch(`/api/store${path}`, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try { body = await response.json(); } catch { throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ.' }); }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}

export const getStoreHome = async signal => (await storeRequest('/home', signal)).data;
export const getStoreFilters = async signal => (await storeRequest('/filters', signal)).data;
export function listStoreProducts(query = {}, signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== '' && value != null) params.set(key, String(value));
  const suffix = params.toString() ? `?${params}` : '';
  return storeRequest(`/products${suffix}`, signal);
}
export const getStoreProductDetail = async (productId, signal) => (await storeRequest(`/products/${productId}`, signal)).data;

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
  let response;
  const authToken = token || (typeof window !== 'undefined'
    ? (window.localStorage?.getItem('clothes_auth_token') || window.sessionStorage?.getItem('clothes_auth_token') || '')
    : '');
  const sessionId = getCartSessionId();
  try {
    response = await fetch(`/api/cart${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(sessionId ? { 'X-Cart-Session': sessionId } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try { body = await response.json(); } catch { throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ.' }); }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body.data;
}

export const getCart = (token = '', signal) => cartRequest('', { signal }, token);
export const addToCart = (payload, token = '') => cartRequest('/items', { method: 'POST', body: JSON.stringify(payload) }, token);
export const updateCartItem = (variantId, SoLuong, token = '') => cartRequest(`/items/${variantId}`, { method: 'PATCH', body: JSON.stringify({ SoLuong }) }, token);
export const removeCartItem = (variantId, token = '') => cartRequest(`/items/${variantId}`, { method: 'DELETE' }, token);
export const clearCart = (token = '') => cartRequest('', { method: 'DELETE' }, token);

async function authedApiRequest(basePath, path, options = {}, token = '') {
  let response;
  const authToken = token || (typeof window !== 'undefined'
    ? (window.localStorage?.getItem('clothes_auth_token') || window.sessionStorage?.getItem('clothes_auth_token') || '')
    : '');
  try {
    response = await fetch(`${basePath}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try { body = await response.json(); } catch { throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ.' }); }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}

export const listAddresses = async (token = '', signal) => (await authedApiRequest('/api/addresses', '', { signal }, token)).data;
export const createAddress = async (payload, token = '') => (await authedApiRequest('/api/addresses', '', { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export const updateAddress = async (id, payload, token = '') => (await authedApiRequest('/api/addresses', `/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }, token)).data;
export const deleteAddress = async (id, token = '') => (await authedApiRequest('/api/addresses', `/${id}`, { method: 'DELETE' }, token)).data;

export const placeOrder = async (payload, token = '') => (await authedApiRequest('/api/orders', '', { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export function listOrders(query = {}, token = '', signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== '' && value != null) params.set(key, String(value));
  const suffix = params.toString() ? `?${params}` : '';
  return authedApiRequest('/api/orders', suffix, { signal }, token);
}
export const getOrderDetail = async (id, token = '', signal) => (await authedApiRequest('/api/orders', `/${id}`, { signal }, token)).data;
export const cancelOrder = async (id, LyDo, token = '') => (await authedApiRequest('/api/orders', `/${id}/cancel`, { method: 'POST', body: JSON.stringify({ LyDo }) }, token)).data;

export function listAdminOrders(query = {}, token = '', signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== '' && value != null) params.set(key, String(value));
  const suffix = params.toString() ? `?${params}` : '';
  return authedApiRequest('/api/admin/orders', suffix, { signal }, token);
}
export const updateAdminOrderStatus = async (orderId, payload, token = '') => (await authedApiRequest('/api/admin/orders', `/${orderId}/status`, { method: 'PATCH', body: JSON.stringify(payload) }, token)).data;
export const resolveOrderCancelRequest = async (orderId, requestId, payload, token = '') => (await authedApiRequest('/api/admin/orders', `/${orderId}/cancel-requests/${requestId}`, { method: 'PATCH', body: JSON.stringify(payload) }, token)).data;

export function listStaffAccounts(query = {}, token = '', signal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== '' && value != null) params.set(key, String(value));
  const suffix = params.toString() ? `?${params}` : '';
  return authedApiRequest('/api/admin/staff', suffix, { signal }, token);
}
export const createStaffAccount = async (payload, token = '') => (await authedApiRequest('/api/admin/staff', '', { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export const updateStaffStatus = async (staffId, TrangThai, token = '') => (await authedApiRequest('/api/admin/staff', `/${staffId}/status`, { method: 'PATCH', body: JSON.stringify({ TrangThai }) }, token)).data;

export const getBankTransferConfig = async signal => (await authedApiRequest('/api/payments', '/bank-transfer/config', { signal })).data;

export const getShippingConfig = async signal => (await authedApiRequest('/api/shipping', '/config', { signal })).data;
export const getGhnProvinces = async signal => (await authedApiRequest('/api/shipping', '/provinces', { signal })).data;
export const getGhnDistricts = async (provinceId, signal) => (await authedApiRequest('/api/shipping', `/districts?provinceId=${encodeURIComponent(provinceId)}`, { signal })).data;
export const getGhnWards = async (districtId, signal) => (await authedApiRequest('/api/shipping', `/wards?districtId=${encodeURIComponent(districtId)}`, { signal })).data;
export const calculateShippingFee = async (payload, signal) => (await authedApiRequest('/api/shipping', '/fee', { method: 'POST', body: JSON.stringify(payload), signal })).data;
export const createAdminGhnShipment = async (orderId, payload = {}, token = '') => (await authedApiRequest('/api/admin/orders', `/${orderId}/ghn/create`, { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export const syncAdminGhnShipment = async (orderId, token = '') => (await authedApiRequest('/api/admin/orders', `/${orderId}/ghn/sync`, { method: 'POST' }, token)).data;
export const cancelAdminGhnShipment = async (orderId, token = '') => (await authedApiRequest('/api/admin/orders', `/${orderId}/ghn/cancel`, { method: 'POST' }, token)).data;
export const getOrderTracking = async (orderId, token = '', signal) => (await authedApiRequest('/api/orders', `/${orderId}/tracking`, { signal }, token)).data;
