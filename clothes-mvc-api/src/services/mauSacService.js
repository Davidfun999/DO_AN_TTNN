import db from '../database/models';
import { fields, own, string, queryFields, paged, searchWhere, find, unique, fail } from './serviceSupport';

function values(input, create = false) {
  fields(input, ['TenMau', 'MaHex'], create ? ['TenMau'] : []);
  const data = {};
  if (own(input, 'TenMau')) data.TenMau = string(input.TenMau, 'TenMau', 60);
  if (own(input, 'MaHex')) {
    data.MaHex = string(input.MaHex, 'MaHex', 7, { nullable: true });
    if (data.MaHex !== null) {
      if (!/^#[0-9a-fA-F]{6}$/.test(data.MaHex)) fail(422, 'INVALID_HEX', 'MaHex phải có dạng #FFFFFF', 'MaHex');
      data.MaHex = data.MaHex.toUpperCase();
    }
  }
  return data;
}
async function list(query) {
  queryFields(query, ['q', 'page', 'limit']);
  return paged(db.MauSac, query, searchWhere(query.q, ['TenMau']), [['TenMau', 'ASC'], ['MaMau', 'ASC']]);
}
async function create(input) {
  const data = values(input, true);
  await unique(db.MauSac, { TenMau: data.TenMau }, 'MaMau', null, 'TenMau');
  return db.MauSac.create(data);
}
async function update(colorId, input) {
  const data = values(input);
  return db.sequelize.transaction(async transaction => {
    const row = await find(db.MauSac, colorId, { transaction, lock: transaction.LOCK.UPDATE });
    if (own(data, 'TenMau')) await unique(db.MauSac, { TenMau: data.TenMau }, 'MaMau', colorId, 'TenMau', transaction);
    return row.update(data, { transaction });
  });
}
async function remove(colorId) {
  return db.sequelize.transaction(async transaction => {
    const row = await find(db.MauSac, colorId, { transaction, lock: transaction.LOCK.UPDATE });
    if (await db.BienTheSanPham.count({ where: { MaMau: colorId }, transaction })) fail(409, 'COLOR_IN_USE', 'Màu còn được biến thể sử dụng');
    await row.destroy({ transaction });
    return null;
  });
}
export default { list, get: colorId => find(db.MauSac, colorId), create, update, remove };
