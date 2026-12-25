import { multipartPayload, validateFiles } from '../utils/resources.js';
import { readAdminToken } from '../utils/adminAuth.js';

export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.errorKey === 'STALE_VERSION'
      ? 'Dữ liệu đã thay đổi. Hãy tải lại bản mới trước khi tiếp tục.'
      : body.errMessage || `Yêu cầu thất bại (${status}).`);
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

export async function request(path, options = {}, token = '') {
  let response;
  const multipart = options.body instanceof FormData;
  const authToken = token || readAdminToken();
  try {
    response = await fetch(`/api/admin${path}`, {
      ...options,
      headers: {
        ...(options.body && !multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend và thử lại.');
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(response.status, { errMessage: 'Máy chủ trả phản hồi không hợp lệ. Kiểm tra backend và cấu hình kết nối.' });
  }
  if (!response.ok || body.errCode !== 0) throw new ApiError(response.status, body);
  return body;
}

async function fetchJson(url, options = {}, token = '') {
  let response;
  const authToken = token || readAdminToken();
  try {
    response = await fetch(url, {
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

// Catalog CRUD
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
  method: id == null ? 'POST' : 'PATCH',
  body: data instanceof FormData ? data : JSON.stringify(data),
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

// Xác thực quản trị
export const loginAccount = payload => fetchJson('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
export const registerAccount = payload => fetchJson('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
export const getCurrentUser = (token, signal) => fetchJson('/api/auth/me', { signal }, token);
export const updateCurrentUser = (payload, token) => fetchJson('/api/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }, token);
export const changeUserPassword = (payload, token) => fetchJson('/api/auth/change-password', { method: 'PATCH', body: JSON.stringify(payload) }, token);
export const logoutAccount = token => fetchJson('/api/auth/logout', { method: 'POST' }, token);

// Duyệt đơn hàng & GHN cho quản trị
export const listAdminOrders = (query = {}, token = '', signal) => request(`/orders${querySuffix(query)}`, { signal }, token);
export const updateAdminOrderStatus = async (orderId, payload, token = '') => (await request(`/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify(payload) }, token)).data;
export const resolveOrderCancelRequest = async (orderId, requestId, payload, token = '') => (await request(`/orders/${orderId}/cancel-requests/${requestId}`, { method: 'PATCH', body: JSON.stringify(payload) }, token)).data;
export const createAdminGhnShipment = async (orderId, payload = {}, token = '') => (await request(`/orders/${orderId}/ghn/create`, { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export const syncAdminGhnShipment = async (orderId, token = '') => (await request(`/orders/${orderId}/ghn/sync`, { method: 'POST' }, token)).data;
export const cancelAdminGhnShipment = async (orderId, token = '') => (await request(`/orders/${orderId}/ghn/cancel`, { method: 'POST' }, token)).data;

export const getShippingConfig = async signal => (await fetchJson('/api/shipping/config', { signal })).data;
export const getGhnProvinces = async signal => (await fetchJson('/api/shipping/provinces', { signal })).data;
export const getGhnDistricts = async (provinceId, signal) => (await fetchJson(`/api/shipping/districts?provinceId=${encodeURIComponent(provinceId)}`, { signal })).data;
export const getGhnWards = async (districtId, signal) => (await fetchJson(`/api/shipping/wards?districtId=${encodeURIComponent(districtId)}`, { signal })).data;

// Quản lý nhân viên (ADMIN)
export const listStaffAccounts = (query = {}, token = '', signal) => request(`/staff${querySuffix(query)}`, { signal }, token);
export const createStaffAccount = async (payload, token = '') => (await request('/staff', { method: 'POST', body: JSON.stringify(payload) }, token)).data;
export const updateStaffStatus = async (staffId, TrangThai, token = '') => (await request(`/staff/${staffId}/status`, { method: 'PATCH', body: JSON.stringify({ TrangThai }) }, token)).data;
