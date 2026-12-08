import db from '../models';
import { fields, own, id, string, statusValue, queryFields, paged, searchWhere, find, reference, unique, lockProduct, lockChildren, fail } from './serviceSupport';
import { prepareImages, publishImages, fileTransaction } from '../config/uploadConfig';

function values(input, mode) {
  const basic = ['MaDanhMuc', 'MaHang', 'TenSanPham', 'MoTa'];
  fields(input, mode === 'status' ? ['TrangThai'] : mode === 'create' ? [...basic, 'TrangThai'] : basic,
    mode === 'create' ? ['MaDanhMuc', 'MaHang', 'TenSanPham'] : mode === 'status' ? ['TrangThai'] : []);
  const data = {};
  if (own(input, 'MaDanhMuc')) data.MaDanhMuc = id(input.MaDanhMuc, 'MaDanhMuc', 422);
  if (own(input, 'MaHang')) data.MaHang = string(input.MaHang, 'MaHang', 40);
  if (own(input, 'TenSanPham')) data.TenSanPham = string(input.TenSanPham, 'TenSanPham', 180);
  if (own(input, 'MoTa')) data.MoTa = string(input.MoTa, 'MoTa', 262144, { nullable: true, empty: true });
  if (own(input, 'TrangThai')) data.TrangThai = statusValue(input.TrangThai);
  return data;
}
async function list(query) {
  queryFields(query, ['q', 'page', 'limit', 'MaDanhMuc', 'TrangThai']);
  const where = searchWhere(query.q, ['MaHang', 'TenSanPham']);
  if (own(query, 'MaDanhMuc')) where.MaDanhMuc = id(query.MaDanhMuc, 'MaDanhMuc');
  if (own(query, 'TrangThai')) {
    if (!['DANG_BAN', 'NGUNG_BAN'].includes(query.TrangThai)) fail(400, 'INVALID_QUERY', 'TrangThai không hợp lệ', 'TrangThai');
    where.TrangThai = query.TrangThai;
  }
  const result = await paged(db.SanPham, query, where, [['MaSanPham', 'DESC']], {
    include: ['DanhMuc', { association: 'Anhs', separate: true, where: { DangSuDung: true }, limit: 1, order: [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']] }],
  });
  result.data = result.data.map(row => {
    const data = row.toJSON();
    data.AnhDaiDien = data.Anhs[0] || null;
    delete data.Anhs;
    return data;
  });
  return result;
}
async function get(productId, transaction) {
  return find(db.SanPham, productId, { transaction, include: [
    'DanhMuc',
    { association: 'Anhs', separate: true, order: [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']] },
    { association: 'BienThes', separate: true, order: [['MaBienThe', 'ASC']], include: ['MauSac', 'KichCo', 'AnhSanPham'] },
  ] });
}
async function create(input, files) {
  const data = values(input, 'create');
  const prepared = await prepareImages(files);
  return fileTransaction(prepared, async transaction => {
    await reference(db.DanhMuc, data.MaDanhMuc, 'MaDanhMuc', transaction);
    await unique(db.SanPham, { MaHang: data.MaHang }, 'MaSanPham', null, 'MaHang', transaction, 'DUPLICATE_PRODUCT_CODE');
    const row = await db.SanPham.create(data, { transaction });
    await publishImages(prepared);
    for (let i = 0; i < prepared.length; i++) {
      await db.AnhSanPham.create({ MaSanPham: row.MaSanPham, DuongDan: prepared[i].url, ThuTu: i, DangSuDung: true, DungChoThuDo: false }, { transaction });
    }
    return get(row.MaSanPham, transaction);
  });
}
async function update(productId, input, mode = 'update') {
  const data = values(input, mode);
  return db.sequelize.transaction(async transaction => {
    const row = await lockProduct(productId, transaction);
    if (own(data, 'MaDanhMuc')) await reference(db.DanhMuc, data.MaDanhMuc, 'MaDanhMuc', transaction);
    if (own(data, 'MaHang')) await unique(db.SanPham, { MaHang: data.MaHang }, 'MaSanPham', productId, 'MaHang', transaction, 'DUPLICATE_PRODUCT_CODE');
    await row.update(data, { transaction });
    return row.reload({ transaction });
  });
}
async function remove(productId) {
  return fileTransaction([], async (transaction, oldUrls) => {
    const row = await lockProduct(productId, transaction);
    const { images, variants } = await lockChildren(productId, transaction);
    if (variants.length) fail(409, 'PRODUCT_HAS_VARIANTS', 'Sản phẩm còn biến thể; hãy ngừng bán hoặc xử lý biến thể trước');
    for (const image of images) {
      oldUrls.push(image.DuongDan);
      await image.destroy({ transaction });
    }
    // Any external FK blocks this destroy and rolls back the image deletions as well.
    await row.destroy({ transaction });
    return null;
  });
}
export default { list, get, create, update, remove };
