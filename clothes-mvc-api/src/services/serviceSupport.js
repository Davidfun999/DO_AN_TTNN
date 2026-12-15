import { Op } from 'sequelize';
import db from '../database/models';
import { ApiError, fail } from '../utils/apiError';
import {
  own,
  integer,
  id,
  boolean,
  string,
  money,
  statusValue,
  fields,
  queryFields,
  pagination,
  searchWhere,
} from '../utils/validation.util';
import {
  errorResponse,
  success,
  listSuccess,
  jsonBody,
} from '../utils/response.util';

export {
  ApiError,
  fail,
  own,
  integer,
  id,
  boolean,
  string,
  money,
  statusValue,
  fields,
  queryFields,
  pagination,
  searchWhere,
  errorResponse,
  success,
  listSuccess,
  jsonBody,
};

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

export default { ApiError, fail, fields, errorResponse };
