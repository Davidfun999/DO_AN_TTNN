import { Op } from 'sequelize';
import db from '../models';

export class ApiError extends Error {
  constructor(status, errorKey, message, errors, details) {
    super(message);
    Object.assign(this, { status, errorKey, errors, details });
  }
}
export const fail = (status, key, message, field) => {
  throw new ApiError(status, key, message, field ? { [field]: message } : undefined);
};
export const own = (data, key) => Object.prototype.hasOwnProperty.call(data, key);
export function integer(value, field, { min = 0, max = 2147483647, status = 422, strings = true } = {}) {
  if ((typeof value !== 'number' && !(strings && typeof value === 'string' && /^\d+$/.test(value))) ||
      !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) {
    fail(status, 'INVALID_INTEGER', `${field} phải là số nguyên từ ${min} đến ${max}`, field);
  }
  return Number(value);
}
export const id = (value, field = 'id', status = 400) => integer(value, field, { min: 1, status });
export function boolean(value, field, strings = false, status = 422) {
  if (value === true || value === 1 || (strings && (value === '1' || value === 'true'))) return true;
  if (value === false || value === 0 || (strings && (value === '0' || value === 'false'))) return false;
  fail(status, 'INVALID_BOOLEAN', `${field} phải là boolean hoặc 0/1`, field);
}
export function string(value, field, max, { nullable = false, empty = false } = {}) {
  if (value === null && nullable) return null;
  if (typeof value !== 'string' || (!empty && !value.trim()) || [...value.trim()].length > max) {
    fail(422, 'INVALID_STRING', `${field} phải là chuỗi${empty ? '' : ' không rỗng'}, tối đa ${max} ký tự`, field);
  }
  return value.trim();
}
export function money(value) {
  if (typeof value !== 'string' || !/^\d{1,18}$/.test(value.trim())) {
    fail(422, 'INVALID_PRICE', 'GiaBan phải là chuỗi số nguyên từ 0 đến 999999999999999999', 'GiaBan');
  }
  return BigInt(value.trim()).toString();
}
export function statusValue(value) {
  const normalized = typeof value === 'string' ? value.trim() : value;
  if (!['DANG_BAN', 'NGUNG_BAN'].includes(normalized)) fail(422, 'INVALID_STATUS', 'TrangThai không hợp lệ', 'TrangThai');
  return normalized;
}
export function fields(body, allowed, required = [], { nonempty = true } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'INVALID_BODY', 'Body phải là object');
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) fail(400, 'UNKNOWN_FIELD', `Không được gửi trường ${key}`, key);
  }
  for (const key of required) if (!own(body, key)) fail(422, 'REQUIRED_FIELD', `Thiếu ${key}`, key);
  if (nonempty && !Object.keys(body).length) fail(422, 'EMPTY_UPDATE', 'Cần ít nhất một trường dữ liệu');
  return body;
}
export function queryFields(query, allowed = []) {
  fields(query, allowed, [], { nonempty: false });
  for (const [key, value] of Object.entries(query)) if (typeof value !== 'string') fail(400, 'INVALID_QUERY', `Query ${key} phải có một giá trị`, key);
}
export function pagination(query) {
  const page = integer(query.page ?? '1', 'page', { min: 1, status: 400 });
  const limit = integer(query.limit ?? '20', 'limit', { min: 1, max: 100, status: 400 });
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset)) fail(400, 'INVALID_QUERY', 'page quá lớn', 'page');
  return { page, limit, offset };
}
export function searchWhere(q, columns) {
  if (q === undefined) return {};
  if (typeof q !== 'string' || [...q.trim()].length > 180) fail(400, 'INVALID_QUERY', 'q phải là chuỗi tối đa 180 ký tự', 'q');
  const term = q.trim();
  return term ? { [Op.or]: columns.map(column => ({ [column]: { [Op.like]: `%${term.replace(/[\\%_]/g, '\\$&')}%` } })) } : {};
}
export async function paged(model, query, where, order, options = {}) {
  const { page, limit, offset } = pagination(query);
  const { rows, count } = await model.findAndCountAll({ ...options, where, order, limit, offset, distinct: true });
  return { data: rows, meta: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
}
export async function find(model, key, options = {}) {
  const row = await model.findByPk(key, options);
  if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên');
  return row;
}
export async function reference(model, key, field, transaction) {
  const row = await model.findByPk(key, { transaction });
  if (!row) fail(422, 'INVALID_REFERENCE', `${field} không tồn tại`, field);
  return row;
}
export async function unique(model, where, pk, excludedId, field, transaction, key = 'DUPLICATE_NAME') {
  const condition = excludedId == null ? where : { ...where, [pk]: { [Op.ne]: excludedId } };
  if (await model.findOne({ where: condition, transaction })) fail(409, key, `${field} đã tồn tại`, field);
}
export const lockProduct = (productId, transaction) => find(db.SanPham, productId, { transaction, lock: transaction.LOCK.UPDATE });
// Every product mutation locks its parent first, then images, then variants in primary-key order.
export async function lockChildren(productId, transaction) {
  const options = { where: { MaSanPham: productId }, transaction, lock: transaction.LOCK.UPDATE };
  const images = await db.AnhSanPham.findAll({ ...options, order: [['MaAnhSanPham', 'ASC']] });
  const variants = await db.BienTheSanPham.findAll({ ...options, order: [['MaBienThe', 'ASC']] });
  return { images, variants };
}
export function child(rows, field, key) {
  const row = rows.find(item => item[field] === key);
  if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên thuộc sản phẩm này');
  return row;
}
export function validImage(images, imageId) {
  const image = images.find(row => row.MaAnhSanPham === imageId && row.DangSuDung);
  if (!image) fail(422, 'INVALID_VARIANT_IMAGE', 'Phải chọn ảnh đang sử dụng của đúng sản phẩm', 'MaAnhSanPham');
  return image;
}
export function imageCanBeRemoved(image, images, variants) {
  if (variants.some(row => row.MaAnhSanPham === image.MaAnhSanPham)) fail(409, 'IMAGE_IN_USE', 'Ảnh còn được biến thể sử dụng; hãy đổi ảnh biến thể trước');
  if (image.DangSuDung && images.filter(row => row.DangSuDung).length <= 1) fail(409, 'LAST_ACTIVE_IMAGE', 'Sản phẩm phải giữ ít nhất một ảnh đang sử dụng');
}
export function checkVersion(row, version) {
  if (row.PhienBan !== version) fail(409, 'STALE_VERSION', 'Phiên bản đã cũ; hãy tải lại biến thể');
}
export function errorResponse(res, error) {
  let normalized = error;
  if (!(error instanceof ApiError)) {
    const code = error.original?.code || error.parent?.code || error.code;
    if (error.name === 'SequelizeUniqueConstraintError') {
      const constraint = error.original?.sqlMessage || '';
      const key = constraint.includes('uq_product_code') ? 'DUPLICATE_PRODUCT_CODE'
        : constraint.includes('uq_variant_sku') ? 'DUPLICATE_SKU'
        : constraint.includes('uq_tai_khoan_ten_dang_nhap') ? 'DUPLICATE_USERNAME'
        : constraint.includes('uq_tai_khoan_email') ? 'DUPLICATE_EMAIL'
        : 'DUPLICATE_VARIANT_OPTIONS';
      const message = key === 'DUPLICATE_USERNAME' ? 'TenDangNhap đã tồn tại'
        : key === 'DUPLICATE_EMAIL' ? 'Email đã tồn tại'
        : 'Mã hàng, SKU hoặc tổ hợp màu–kích cỡ đã tồn tại';
      normalized = new ApiError(409, key, message);
    } else if (error.name === 'SequelizeForeignKeyConstraintError') {
      normalized = new ApiError(409, 'RESOURCE_IN_USE', 'Dữ liệu đang được liên kết hoặc liên kết vừa thay đổi; hãy tải lại');
    } else if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(code)) {
      normalized = new ApiError(409, 'CONCURRENT_MODIFICATION', 'Có thao tác đồng thời; hãy thử lại');
    } else if (error.name?.includes('Connection') || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST'].includes(code)) {
      normalized = new ApiError(503, 'DATABASE_UNAVAILABLE', 'Tạm thời không kết nối được database');
    } else {
      console.error('Unexpected API error:', error);
      normalized = new ApiError(500, 'INTERNAL_ERROR', 'Có lỗi máy chủ');
    }
  }
  return res.status(normalized.status).json({ errCode: normalized.status, errMessage: normalized.message, errorKey: normalized.errorKey,
    ...(normalized.errors ? { errors: normalized.errors } : {}), ...(normalized.details ? { details: normalized.details } : {}), data: null });
}
export const success = (res, data, status = 200) => res.status(status).json({ errCode: 0, errMessage: 'Thành công', data });
export const listSuccess = (res, result) => res.json({ errCode: 0, errMessage: 'Thành công', ...result });
export function jsonBody(req) {
  if (!req.is('application/json')) fail(415, 'UNSUPPORTED_CONTENT_TYPE', 'Yêu cầu Content-Type: application/json');
  return req.body;
}
export default { ApiError, fail, fields, errorResponse };
