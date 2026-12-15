import db from '../database/models';
import { ApiError, fields, own, boolean, queryFields, paged, find, lockProduct, lockChildren, child, imageCanBeRemoved, fail } from './serviceSupport';
import { prepareImages, publishImages, fileTransaction } from './image.service';

async function list(productId, query) {
  queryFields(query, ['DangSuDung', 'selectable', 'page', 'limit']);
  const where = { MaSanPham: productId };
  if (own(query, 'DangSuDung')) where.DangSuDung = boolean(query.DangSuDung, 'DangSuDung', true, 400);
  if (own(query, 'selectable') && boolean(query.selectable, 'selectable', true, 400)) {
    if (where.DangSuDung === false) fail(400, 'INVALID_QUERY', 'selectable=true không kết hợp với DangSuDung=false');
    where.DangSuDung = true;
  }
  await find(db.SanPham, productId);
  return paged(db.AnhSanPham, query, where, [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']]);
}
async function get(productId, imageId) {
  await find(db.SanPham, productId);
  const row = await db.AnhSanPham.findOne({ where: { MaSanPham: productId, MaAnhSanPham: imageId } });
  if (!row) fail(404, 'NOT_FOUND', 'Không tìm thấy ảnh thuộc sản phẩm này');
  const SoBienTheSuDung = await db.BienTheSanPham.count({ where: { MaAnhSanPham: imageId } });
  return { ...row.toJSON(), SoBienTheSuDung };
}
async function create(productId, input, files) {
  fields(input, [], [], { nonempty: false });
  const prepared = await prepareImages(files);
  return fileTransaction(prepared, async transaction => {
    await lockProduct(productId, transaction);
    const { images } = await lockChildren(productId, transaction);
    const next = images.reduce((max, image) => Math.max(max, image.ThuTu), -1) + 1;
    if (next + prepared.length - 1 > 2147483647) fail(422, 'IMAGE_ORDER_OVERFLOW', 'Thứ tự ảnh vượt miền INT');
    await publishImages(prepared);
    const rows = [];
    for (let i = 0; i < prepared.length; i++) {
      rows.push(await db.AnhSanPham.create({ MaSanPham: productId, DuongDan: prepared[i].url, ThuTu: next + i, DangSuDung: true, DungChoThuDo: false }, { transaction }));
    }
    return { Anhs: rows };
  });
}
async function replace(productId, imageId, input, files) {
  fields(input, ['XacNhanAnhHuong'], [], { nonempty: false });
  const confirmed = own(input, 'XacNhanAnhHuong') ? boolean(input.XacNhanAnhHuong, 'XacNhanAnhHuong', true) : false;
  if (!files || files.length !== 1) fail(422, 'IMAGE_REQUIRED', 'Thay ảnh phải gửi đúng một file image', 'image');
  const prepared = await prepareImages(files);
  return fileTransaction(prepared, async (transaction, oldUrls) => {
    await lockProduct(productId, transaction);
    const { images, variants } = await lockChildren(productId, transaction);
    const row = child(images, 'MaAnhSanPham', imageId);
    const count = variants.filter(variant => variant.MaAnhSanPham === imageId).length;
    if (count && !confirmed) throw new ApiError(409, 'IMAGE_IN_USE_CONFIRMATION_REQUIRED', 'Ảnh đang được biến thể sử dụng; cần XacNhanAnhHuong=true', undefined, { SoBienTheSuDung: count });
    await publishImages(prepared);
    oldUrls.push(row.DuongDan);
    await row.update({ DuongDan: prepared[0].url }, { transaction });
    return { ...row.toJSON(), SoBienTheSuDung: count };
  });
}
async function status(productId, imageId, input) {
  fields(input, ['DangSuDung'], ['DangSuDung']);
  const active = boolean(input.DangSuDung, 'DangSuDung');
  return db.sequelize.transaction(async transaction => {
    await lockProduct(productId, transaction);
    const { images, variants } = await lockChildren(productId, transaction);
    const row = child(images, 'MaAnhSanPham', imageId);
    if (!active) imageCanBeRemoved(row, images, variants);
    return row.update({ DangSuDung: active }, { transaction });
  });
}
async function remove(productId, imageId) {
  return fileTransaction([], async (transaction, oldUrls) => {
    await lockProduct(productId, transaction);
    const { images, variants } = await lockChildren(productId, transaction);
    const row = child(images, 'MaAnhSanPham', imageId);
    imageCanBeRemoved(row, images, variants);
    oldUrls.push(row.DuongDan);
    await row.destroy({ transaction });
    return null;
  });
}
export default { list, get, create, replace, status, remove };
