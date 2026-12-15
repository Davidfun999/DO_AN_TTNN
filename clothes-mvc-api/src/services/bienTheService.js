import db from '../database/models';
import { fields, own, id, integer, string, boolean, money, queryFields, paged, searchWhere, find, reference, unique, lockProduct, lockChildren, child, validImage, checkVersion, fail } from './serviceSupport';

const editable = ['SKU', 'MaMau', 'MaKichCo', 'GiaBan'];
function values(input, mode) {
  const allowed = mode === 'create' ? [...editable, 'MaAnhSanPham', 'NguongCanhBao', 'DangBan'] : mode === 'image' ? ['MaAnhSanPham'] : mode === 'status' ? ['DangBan'] : mode === 'threshold' ? ['NguongCanhBao'] : editable;
  fields(input, mode === 'create' ? allowed : [...allowed, 'PhienBan'], mode === 'create' ? [...editable, 'MaAnhSanPham'] : mode === 'update' ? ['PhienBan'] : [...allowed, 'PhienBan']);
  const data = {};
  for (const field of ['MaMau', 'MaKichCo', 'MaAnhSanPham']) if (own(input, field)) data[field] = id(input[field], field, 422);
  if (own(input, 'SKU')) data.SKU = string(input.SKU, 'SKU', 60);
  if (own(input, 'GiaBan')) data.GiaBan = money(input.GiaBan);
  if (own(input, 'NguongCanhBao')) data.NguongCanhBao = integer(input.NguongCanhBao, 'NguongCanhBao');
  if (own(input, 'DangBan')) data.DangBan = boolean(input.DangBan, 'DangBan');
  if (!Object.keys(data).length) fail(422, 'EMPTY_UPDATE', 'Cần ít nhất một trường cần sửa ngoài PhienBan');
  return { data, version: mode === 'create' ? undefined : integer(input.PhienBan, 'PhienBan', { max: 4294967295 }) };
}
async function list(productId, query) {
  queryFields(query, ['MaMau', 'MaKichCo', 'DangBan', 'q', 'page', 'limit']);
  const where = { MaSanPham: productId, ...searchWhere(query.q, ['SKU']) };
  for (const field of ['MaMau', 'MaKichCo']) if (own(query, field)) where[field] = id(query[field], field);
  if (own(query, 'DangBan')) where.DangBan = boolean(query.DangBan, 'DangBan', true, 400);
  await find(db.SanPham, productId);
  return paged(db.BienTheSanPham, query, where, [['MaBienThe', 'ASC']], { include: ['MauSac', 'KichCo', 'AnhSanPham'] });
}
async function get(productId, variantId, transaction) {
  const row = await db.BienTheSanPham.findOne({ where: { MaSanPham: productId, MaBienThe: variantId }, include: ['MauSac', 'KichCo', 'AnhSanPham'], transaction });
  if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy biến thể thuộc sản phẩm này');
  return row;
}
async function validate(data, productId, variantId, images, transaction) {
  validImage(images, data.MaAnhSanPham);
  await reference(db.MauSac, data.MaMau, 'MaMau', transaction);
  await reference(db.KichCo, data.MaKichCo, 'MaKichCo', transaction);
  await unique(db.BienTheSanPham, { SKU: data.SKU }, 'MaBienThe', variantId, 'SKU', transaction, 'DUPLICATE_SKU');
  await unique(db.BienTheSanPham, { MaSanPham: productId, MaMau: data.MaMau, MaKichCo: data.MaKichCo }, 'MaBienThe', variantId, 'MaMau/MaKichCo', transaction, 'DUPLICATE_VARIANT_OPTIONS');
}
async function create(productId, input) {
  const { data } = values(input, 'create');
  return db.sequelize.transaction(async transaction => {
    await lockProduct(productId, transaction);
    const { images } = await lockChildren(productId, transaction);
    await validate(data, productId, null, images, transaction);
    const row = await db.BienTheSanPham.create({ ...data, MaSanPham: productId, SoLuongTon: 0, PhienBan: 0 }, { transaction });
    return get(productId, row.MaBienThe, transaction);
  });
}
async function update(productId, variantId, input, mode = 'update') {
  const { data, version } = values(input, mode);
  return db.sequelize.transaction(async transaction => {
    await lockProduct(productId, transaction);
    const { images, variants } = await lockChildren(productId, transaction);
    const row = child(variants, 'MaBienThe', variantId);
    checkVersion(row, version);
    if (version === 4294967295) fail(409, 'VERSION_EXHAUSTED', 'PhienBan đã đạt giới hạn INT unsigned');
    await validate({ ...row.toJSON(), ...data }, productId, variantId, images, transaction);
    const [updated] = await db.BienTheSanPham.update({ ...data, PhienBan: db.sequelize.literal('PhienBan + 1') }, {
      where: { MaBienThe: variantId, MaSanPham: productId, PhienBan: version }, transaction,
    });
    if (updated !== 1) fail(409, 'STALE_VERSION', 'Phiên bản đã cũ; hãy tải lại biến thể');
    return get(productId, variantId, transaction);
  });
}
async function adjustStock(productId, variantId, input, actorId = null) {
  fields(input, ['SoLuongTon', 'LyDo', 'PhienBan'], ['SoLuongTon', 'PhienBan']);
  const SoLuongTon = integer(input.SoLuongTon, 'SoLuongTon', { min: 0 });
  const LyDo = own(input, 'LyDo') && input.LyDo !== null && input.LyDo !== ''
    ? string(input.LyDo, 'LyDo', 255)
    : 'Điều chỉnh tồn kho';
  const version = integer(input.PhienBan, 'PhienBan', { max: 4294967295 });
  return db.sequelize.transaction(async transaction => {
    await lockProduct(productId, transaction);
    const { variants } = await lockChildren(productId, transaction);
    const row = child(variants, 'MaBienThe', variantId);
    checkVersion(row, version);
    if (version === 4294967295) fail(409, 'VERSION_EXHAUSTED', 'PhienBan đã đạt giới hạn INT unsigned');
    const [updated] = await db.BienTheSanPham.update({ SoLuongTon, PhienBan: db.sequelize.literal('PhienBan + 1') }, {
      where: { MaBienThe: variantId, MaSanPham: productId, PhienBan: version }, transaction,
    });
    if (updated !== 1) fail(409, 'STALE_VERSION', 'Phiên bản đã cũ; hãy tải lại biến thể');
    await db.DieuChinhSoLuong.create({
      MaBienThe: variantId,
      SoLuongTruoc: row.SoLuongTon,
      SoLuongSau: SoLuongTon,
      LyDo,
      MaNguoiThucHien: actorId,
    }, { transaction });
    return get(productId, variantId, transaction);
  });
}
async function remove(productId, variantId, query) {
  queryFields(query, ['PhienBan']);
  if (!own(query, 'PhienBan')) fail(400, 'VERSION_REQUIRED', 'Cần query PhienBan', 'PhienBan');
  const version = integer(query.PhienBan, 'PhienBan', { max: 4294967295, status: 400 });
  return db.sequelize.transaction(async transaction => {
    await lockProduct(productId, transaction);
    const { variants } = await lockChildren(productId, transaction);
    const row = child(variants, 'MaBienThe', variantId);
    checkVersion(row, version);
    if (row.SoLuongTon !== 0) fail(409, 'VARIANT_HAS_STOCK', 'Không thể xóa biến thể có tồn kho khác 0');
    const removed = await db.BienTheSanPham.destroy({ where: { MaBienThe: variantId, MaSanPham: productId, PhienBan: version }, transaction });
    if (removed !== 1) fail(409, 'STALE_VERSION', 'Phiên bản đã cũ; hãy tải lại biến thể');
    return null;
  });
}
export default { list, get, create, update, adjustStock, remove };
