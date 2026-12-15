import db from '../database/models';
import { fields, own, id, string, boolean, queryFields, paged, searchWhere, find, unique, fail } from './serviceSupport';

function values(input, mode) {
  fields(input, mode === 'visibility' ? ['DangHienThi'] : mode === 'create' ? ['TenDanhMuc', 'MaDanhMucCha', 'DangHienThi'] : ['TenDanhMuc', 'MaDanhMucCha'], mode === 'create' ? ['TenDanhMuc'] : mode === 'visibility' ? ['DangHienThi'] : []);
  const data = {};
  if (own(input, 'TenDanhMuc')) data.TenDanhMuc = string(input.TenDanhMuc, 'TenDanhMuc', 100);
  if (own(input, 'MaDanhMucCha')) data.MaDanhMucCha = input.MaDanhMucCha === null ? null : id(input.MaDanhMucCha, 'MaDanhMucCha', 422);
  if (own(input, 'DangHienThi')) data.DangHienThi = boolean(input.DangHienThi, 'DangHienThi');
  return data;
}
async function lockTree(transaction) {
  return db.DanhMuc.findAll({ order: [['MaDanhMuc', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
}
export function checkParent(rows, categoryId, parentId) {
  const byId = new Map(rows.map(row => [row.MaDanhMuc, row]));
  const visited = new Set();
  let next = parentId;
  while (next != null) {
    if (next === categoryId || visited.has(next)) fail(422, 'CATEGORY_CYCLE', 'Không được chọn chính mình hoặc hậu duệ làm loại cha', 'MaDanhMucCha');
    visited.add(next);
    const parent = byId.get(next);
    if (!parent) fail(422, 'INVALID_REFERENCE', 'Loại cha không tồn tại', 'MaDanhMucCha');
    next = parent.MaDanhMucCha;
  }
}
async function list(query) {
  queryFields(query, ['q', 'page', 'limit', 'DangHienThi', 'MaDanhMucCha']);
  const where = searchWhere(query.q, ['TenDanhMuc']);
  if (own(query, 'DangHienThi')) where.DangHienThi = boolean(query.DangHienThi, 'DangHienThi', true, 400);
  if (own(query, 'MaDanhMucCha')) where.MaDanhMucCha = query.MaDanhMucCha === 'root' ? null : id(query.MaDanhMucCha, 'MaDanhMucCha');
  return paged(db.DanhMuc, query, where, [['TenDanhMuc', 'ASC'], ['MaDanhMuc', 'ASC']]);
}
async function tree(query) {
  queryFields(query, ['q']);
  const all = await db.DanhMuc.findAll({ order: [['TenDanhMuc', 'ASC'], ['MaDanhMuc', 'ASC']], raw: true });
  const nodes = new Map(all.map(row => [row.MaDanhMuc, { ...row, DangHienThi: Boolean(row.DangHienThi), children: [] }]));
  let keep = null;
  if (query.q?.trim()) {
    const matches = await db.DanhMuc.findAll({ where: searchWhere(query.q, ['TenDanhMuc']), attributes: ['MaDanhMuc'], raw: true });
    keep = new Set();
    for (const match of matches) {
      let current = nodes.get(match.MaDanhMuc);
      while (current && !keep.has(current.MaDanhMuc)) { keep.add(current.MaDanhMuc); current = nodes.get(current.MaDanhMucCha); }
    }
  } else searchWhere(query.q, ['TenDanhMuc']);
  const result = [];
  for (const row of nodes.values()) {
    if (keep && !keep.has(row.MaDanhMuc)) continue;
    const parent = nodes.get(row.MaDanhMucCha);
    if (parent) parent.children.push(row); else result.push(row);
  }
  return result;
}
async function create(input) {
  const data = values(input, 'create');
  return db.sequelize.transaction(async transaction => {
    const rows = await lockTree(transaction);
    checkParent(rows, null, data.MaDanhMucCha);
    await unique(db.DanhMuc, { TenDanhMuc: data.TenDanhMuc, MaDanhMucCha: data.MaDanhMucCha ?? null }, 'MaDanhMuc', null, 'TenDanhMuc', transaction);
    return db.DanhMuc.create(data, { transaction });
  });
}
async function update(categoryId, input, mode = 'update') {
  const data = values(input, mode);
  return db.sequelize.transaction(async transaction => {
    const rows = await lockTree(transaction);
    const row = rows.find(item => item.MaDanhMuc === categoryId);
    if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy loại sản phẩm');
    const parentId = own(data, 'MaDanhMucCha') ? data.MaDanhMucCha : row.MaDanhMucCha;
    checkParent(rows, categoryId, parentId);
    await unique(db.DanhMuc, { TenDanhMuc: data.TenDanhMuc ?? row.TenDanhMuc, MaDanhMucCha: parentId }, 'MaDanhMuc', categoryId, 'TenDanhMuc', transaction);
    return row.update(data, { transaction });
  });
}
async function remove(categoryId) {
  return db.sequelize.transaction(async transaction => {
    const rows = await lockTree(transaction);
    const row = rows.find(item => item.MaDanhMuc === categoryId);
    if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy loại sản phẩm');
    if (rows.some(item => item.MaDanhMucCha === categoryId) || await db.SanPham.count({ where: { MaDanhMuc: categoryId }, transaction })) fail(409, 'CATEGORY_IN_USE', 'Loại có loại con hoặc sản phẩm; hãy dùng chức năng ẩn');
    await row.destroy({ transaction });
    return null;
  });
}
export default { list, tree, get: categoryId => find(db.DanhMuc, categoryId), create, update, remove };
