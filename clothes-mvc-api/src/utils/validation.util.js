import { Op } from 'sequelize';
import { fail } from './apiError';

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
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string') fail(400, 'INVALID_QUERY', `Query ${key} phải có một giá trị`, key);
  }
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
