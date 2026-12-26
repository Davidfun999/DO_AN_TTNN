import { Op } from 'sequelize';
import db from '../database/models';
import { fields, own, id, string, statusValue, queryFields, paged, searchWhere, find, reference, unique, lockProduct, lockChildren, fail } from './serviceSupport';
import { prepareImages, publishImages, fileTransaction } from './image.service';

function stripDiacritics(value) {
  return String(value || '')
    .replace(/[Đđ]/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

export function categoryPrefix(categoryName) {
  const words = stripDiacritics(categoryName)
    .replace(/[^A-Z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'SP';
  if (words.length === 1) return words[0].slice(0, 2).padEnd(2, 'X').slice(0, 4);
  return words.map(w => w[0]).join('').slice(0, 6);
}

async function generateProductCode(categoryName, transaction) {
  const prefix = categoryPrefix(categoryName);
  const existing = await db.SanPham.findAll({
    where: { MaHang: { [Op.like]: `${prefix}-%` } },
    attributes: ['MaHang'],
    transaction,
  });
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxNum = 0;
  for (const row of existing) {
    const match = pattern.exec(row.MaHang);
    if (match) {
      const num = Number(match[1]);
      if (Number.isSafeInteger(num) && num > maxNum) maxNum = num;
    }
  }
  let candidateNum = maxNum + 1;
  while (true) {
    const code = `${prefix}-${String(candidateNum).padStart(4, '0')}`;
    const clash = await db.SanPham.findOne({ where: { MaHang: code }, attributes: ['MaSanPham'], transaction });
    if (!clash) return code;
    candidateNum += 1;
  }
}

async function nextCode(query = {}) {
  queryFields(query, ['MaDanhMuc']);
  if (!own(query, 'MaDanhMuc') || query.MaDanhMuc === '') {
    return { MaHang: await generateProductCode('SP') };
  }
  const category = await reference(db.DanhMuc, id(query.MaDanhMuc, 'MaDanhMuc', 400), 'MaDanhMuc');
  return { MaHang: await generateProductCode(category.TenDanhMuc) };
}

function values(input, mode) {
  const basic = ['MaDanhMuc', 'MaHang', 'TenSanPham', 'MoTa'];
  fields(input, mode === 'status' ? ['TrangThai'] : mode === 'create' ? [...basic, 'TrangThai'] : basic,
    mode === 'create' ? ['MaDanhMuc', 'TenSanPham'] : mode === 'status' ? ['TrangThai'] : []);
  const data = {};
  if (own(input, 'MaDanhMuc')) data.MaDanhMuc = id(input.MaDanhMuc, 'MaDanhMuc', 422);
  if (own(input, 'MaHang')) {
    const isBlankOnCreate = mode === 'create' && (input.MaHang === null || (typeof input.MaHang === 'string' && !input.MaHang.trim()));
    if (!isBlankOnCreate) data.MaHang = string(input.MaHang, 'MaHang', 40);
  }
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
    include: [
      'DanhMuc',
      { association: 'Anhs', separate: true, where: { DangSuDung: true }, limit: 1, order: [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']] },
      { association: 'BienThes', separate: true, attributes: ['SoLuongTon'] },
    ],
  });
  result.data = result.data.map(row => {
    const data = row.toJSON();
    data.AnhDaiDien = data.Anhs[0] || null;
    data.TongTonKho = (data.BienThes || []).reduce((sum, v) => sum + Number(v.SoLuongTon || 0), 0);
    delete data.Anhs;
    delete data.BienThes;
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
    const category = await reference(db.DanhMuc, data.MaDanhMuc, 'MaDanhMuc', transaction);
    if (!data.MaHang) {
      data.MaHang = await generateProductCode(category?.TenDanhMuc || 'SP', transaction);
    }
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
export default { list, get, create, update, remove, nextCode };
