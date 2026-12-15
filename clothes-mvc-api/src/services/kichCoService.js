import db from '../database/models';
import { fields, own, id, integer, string, queryFields, paged, searchWhere, find, unique, fail } from './serviceSupport';

function values(input, create = false) {
  fields(input, ['TenKichCo', 'ThuTu'], create ? ['TenKichCo'] : []);
  const data = {};
  if (own(input, 'TenKichCo')) data.TenKichCo = string(input.TenKichCo, 'TenKichCo', 30);
  if (own(input, 'ThuTu')) data.ThuTu = integer(input.ThuTu, 'ThuTu');
  return data;
}
async function list(query) {
  queryFields(query, ['q', 'page', 'limit']);
  return paged(db.KichCo, query, searchWhere(query.q, ['TenKichCo']), [['ThuTu', 'ASC'], ['MaKichCo', 'ASC']]);
}
async function create(input) {
  const data = values(input, true);
  await unique(db.KichCo, { TenKichCo: data.TenKichCo }, 'MaKichCo', null, 'TenKichCo');
  return db.KichCo.create(data);
}
async function update(sizeId, input) {
  const data = values(input);
  return db.sequelize.transaction(async transaction => {
    const row = await find(db.KichCo, sizeId, { transaction, lock: transaction.LOCK.UPDATE });
    if (own(data, 'TenKichCo')) await unique(db.KichCo, { TenKichCo: data.TenKichCo }, 'MaKichCo', sizeId, 'TenKichCo', transaction);
    return row.update(data, { transaction });
  });
}
async function order(input) {
  fields(input, ['items'], ['items']);
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 1000) fail(422, 'INVALID_ORDER', 'items phải có từ 1 đến 1000 kích cỡ');
  const items = input.items.map(item => {
    fields(item, ['MaKichCo', 'ThuTu'], ['MaKichCo', 'ThuTu']);
    return { MaKichCo: id(item.MaKichCo, 'MaKichCo', 422), ThuTu: integer(item.ThuTu, 'ThuTu') };
  }).sort((a, b) => a.MaKichCo - b.MaKichCo);
  if (new Set(items.map(item => item.MaKichCo)).size !== items.length) fail(422, 'DUPLICATE_SIZE_ID', 'Không được lặp MaKichCo');
  return db.sequelize.transaction(async transaction => {
    const rows = [];
    for (const item of items) rows.push(await find(db.KichCo, item.MaKichCo, { transaction, lock: transaction.LOCK.UPDATE }));
    for (let i = 0; i < items.length; i++) await rows[i].update({ ThuTu: items[i].ThuTu }, { transaction });
    return rows;
  });
}
async function remove(sizeId) {
  return db.sequelize.transaction(async transaction => {
    const row = await find(db.KichCo, sizeId, { transaction, lock: transaction.LOCK.UPDATE });
    if (await db.BienTheSanPham.count({ where: { MaKichCo: sizeId }, transaction })) fail(409, 'SIZE_IN_USE', 'Kích cỡ còn được biến thể sử dụng');
    await row.destroy({ transaction });
    return null;
  });
}
export default { list, get: sizeId => find(db.KichCo, sizeId), create, update, order, remove };
