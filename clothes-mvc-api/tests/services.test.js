const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const sharp = require('sharp');
process.env.UPLOAD_DIR = `.tmp/service-tests-${process.pid}`;
const db = require('../src/database/models');
const variants = require('../src/services/bienTheService').default;
const images = require('../src/services/anhSanPhamService').default;
const products = require('../src/services/sanPhamService').default;
const sizes = require('../src/services/kichCoService').default;
const categories = require('../src/services/danhMucService').default;
const upload = require('../src/services/image.service');

function instance(data) {
  return { ...data, toJSON() { return { ...data, ...Object.fromEntries(Object.entries(this).filter(([, value]) => typeof value !== 'function')) }; },
    async update(values) { Object.assign(this, values); return this; }, async destroy() {}, async reload() { return this; } };
}
function setup(t, { imageRows, variantRows } = {}) {
  const calls = [];
  const transaction = { LOCK: { UPDATE: 'UPDATE' }, async commit() { calls.push('commit'); }, async rollback() { calls.push('rollback'); } };
  t.mock.method(db.sequelize, 'transaction', async work => {
    if (!work) return transaction;
    try { const result = await work(transaction); await transaction.commit(); return result; }
    catch (error) { await transaction.rollback(); throw error; }
  });
  const product = instance({ MaSanPham: 1 });
  const imageList = imageRows || [instance({ MaAnhSanPham: 10, MaSanPham: 1, DangSuDung: true, ThuTu: 0, DuongDan: '/uploads/products/test.png' })];
  const variantList = variantRows || [];
  t.mock.method(db.SanPham, 'findByPk', async (_key, options) => { assert.equal(options.transaction, transaction); calls.push('product'); return product; });
  t.mock.method(db.AnhSanPham, 'findAll', async options => { assert.equal(options.transaction, transaction); assert.equal(options.lock, 'UPDATE'); calls.push('images'); return imageList; });
  t.mock.method(db.BienTheSanPham, 'findAll', async options => { assert.equal(options.transaction, transaction); assert.equal(options.lock, 'UPDATE'); calls.push('variants'); return variantList; });
  t.mock.method(db.MauSac, 'findByPk', async () => instance({ MaMau: 1 }));
  t.mock.method(db.KichCo, 'findByPk', async () => instance({ MaKichCo: 1 }));
  t.mock.method(db.BienTheSanPham, 'findOne', async () => null);
  return { transaction, calls, product, imageList, variantList };
}
const newVariant = { MaMau: 1, MaKichCo: 1, MaAnhSanPham: 10, SKU: 'AO-DEN-M', GiaBan: '999999999999999999' };

test('variant creation locks parent before children, enforces selected image and zero stock', async t => {
  const state = setup(t);
  let saved;
  t.mock.method(db.BienTheSanPham, 'create', async (data, options) => { assert.equal(options.transaction, state.transaction); saved = data; return instance({ ...data, MaBienThe: 1 }); });
  t.mock.method(db.BienTheSanPham, 'findOne', async options => options.include ? instance({ ...saved, MaBienThe: 1 }) : null);
  const row = await variants.create(1, newVariant);
  assert.equal(row.GiaBan, '999999999999999999');
  assert.equal(saved.SoLuongTon, 0);
  assert.equal(saved.PhienBan, 0);
  assert.equal(saved.MaSanPham, 1);
  assert.deepEqual(state.calls, ['product', 'images', 'variants', 'commit']);
});
test('variant image must be in the locked product and active', async t => {
  const state = setup(t);
  t.mock.method(db.BienTheSanPham, 'create', () => assert.fail('Invalid variant must not be inserted'));
  await assert.rejects(variants.create(1, { ...newVariant, MaAnhSanPham: 99 }), { errorKey: 'INVALID_VARIANT_IMAGE' });
  state.imageList[0].DangSuDung = false;
  await assert.rejects(variants.create(1, newVariant), { errorKey: 'INVALID_VARIANT_IMAGE' });
  assert.equal(state.calls.filter(value => value === 'rollback').length, 2);
});
test('variant SKU and stopped option combinations still conflict', async t => {
  setup(t);
  t.mock.method(db.BienTheSanPham, 'findOne', async () => instance({ SKU: newVariant.SKU, DangBan: false }));
  await assert.rejects(variants.create(1, newVariant), { errorKey: 'DUPLICATE_SKU' });
  t.mock.method(db.BienTheSanPham, 'findOne', async options => options.where.SKU ? null : instance({ DangBan: false }));
  await assert.rejects(variants.create(1, newVariant), { errorKey: 'DUPLICATE_VARIANT_OPTIONS' });
});
test('update uses version predicate and database increment; stale and legacy missing images fail', async t => {
  const row = instance({ ...newVariant, MaBienThe: 3, MaSanPham: 1, PhienBan: 2, SoLuongTon: 0 });
  const state = setup(t, { variantRows: [row] });
  let write;
  t.mock.method(db.BienTheSanPham, 'update', async (data, options) => { write = { data, options }; return [1]; });
  t.mock.method(db.BienTheSanPham, 'findOne', async options => options.include ? instance({ ...row.toJSON(), PhienBan: 3 }) : null);
  const updated = await variants.update(1, 3, { GiaBan: '0', PhienBan: 2 });
  assert.equal(updated.PhienBan, 3);
  assert.deepEqual(write.options.where, { MaBienThe: 3, MaSanPham: 1, PhienBan: 2 });
  assert.equal(write.options.transaction, state.transaction);
  assert.equal(write.data.PhienBan.val, 'PhienBan + 1');
  assert.equal(write.data.SoLuongTon, undefined);
  await assert.rejects(variants.update(1, 3, { GiaBan: '1', PhienBan: 1 }), { errorKey: 'STALE_VERSION' });
  row.MaAnhSanPham = null;
  await assert.rejects(variants.update(1, 3, { DangBan: false, PhienBan: 2 }, 'status'), { errorKey: 'INVALID_VARIANT_IMAGE' });
  await variants.update(1, 3, { MaAnhSanPham: 10, PhienBan: 2 }, 'image');
});
test('variant deletion checks version, inventory and URL ownership', async t => {
  const row = instance({ MaBienThe: 3, MaSanPham: 1, PhienBan: 0, SoLuongTon: 4 });
  setup(t, { variantRows: [row] });
  t.mock.method(db.BienTheSanPham, 'destroy', async options => { assert.equal(options.where.PhienBan, 0); return 1; });
  await assert.rejects(variants.remove(1, 3, { PhienBan: '1' }), { errorKey: 'STALE_VERSION' });
  await assert.rejects(variants.remove(1, 3, { PhienBan: '0' }), { errorKey: 'VARIANT_HAS_STOCK' });
  await assert.rejects(variants.remove(1, 9, { PhienBan: '0' }), { status: 404 });
  row.SoLuongTon = 0;
  assert.equal(await variants.remove(1, 3, { PhienBan: '0' }), null);
});
test('image status/delete protect references, final active image and ownership', async t => {
  const state = setup(t, { variantRows: [instance({ MaAnhSanPham: 10, DangBan: false })] });
  await assert.rejects(images.status(1, 10, { DangSuDung: false }), { errorKey: 'IMAGE_IN_USE' });
  await assert.rejects(images.remove(1, 10), { errorKey: 'IMAGE_IN_USE' });
  state.variantList.length = 0;
  await assert.rejects(images.remove(1, 10), { errorKey: 'LAST_ACTIVE_IMAGE' });
  await assert.rejects(images.status(1, 99, { DangSuDung: false }), { status: 404 });
  state.imageList.push(instance({ MaAnhSanPham: 11, DangSuDung: true }));
  assert.equal((await images.status(1, 10, { DangSuDung: false })).DangSuDung, false);
});
test('image replacement requires confirmation, retains ID and cleans old files only after commit', async t => {
  const state = setup(t, { variantRows: [instance({ MaAnhSanPham: 10 }), instance({ MaAnhSanPham: 10, DangBan: false })] });
  const buffer = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#000' } }).png().toBuffer();
  const files = [{ buffer, mimetype: 'image/png' }];
  await assert.rejects(images.replace(1, 10, {}, files), error => error.errorKey === 'IMAGE_IN_USE_CONFIRMATION_REQUIRED' && error.details.SoBienTheSuDung === 2);
  t.mock.method(db.AnhSanPham, 'count', async () => { assert.equal(state.calls.at(-1), 'commit'); return 0; });
  const result = await images.replace(1, 10, { XacNhanAnhHuong: 'true' }, files);
  try {
    assert.equal(result.MaAnhSanPham, 10);
    assert.notEqual(result.DuongDan, '/uploads/products/test.png');
    await fs.access(upload.managedFile(result.DuongDan));
  } finally { await fs.unlink(upload.managedFile(result.DuongDan)); }
});
test('product delete preserves images on variants or external FK and commits before cleanup', async t => {
  const state = setup(t, { variantRows: [instance({ MaBienThe: 1 })] });
  let deletedImage = false;
  state.imageList[0].destroy = async () => { deletedImage = true; };
  await assert.rejects(products.remove(1), { errorKey: 'PRODUCT_HAS_VARIANTS' });
  assert.equal(deletedImage, false);
  state.variantList.length = 0;
  state.product.destroy = async () => { throw Object.assign(new Error('external FK'), { name: 'SequelizeForeignKeyConstraintError' }); };
  await assert.rejects(products.remove(1), { name: 'SequelizeForeignKeyConstraintError' });
  assert.equal(state.calls.at(-1), 'rollback');
  state.product.destroy = async () => {};
  t.mock.method(db.AnhSanPham, 'count', async () => { assert.equal(state.calls.at(-1), 'commit'); return 1; });
  assert.equal(await products.remove(1), null);
});
test('product creation uses one transaction for product plus all images', async t => {
  const state = setup(t);
  const buffer = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();
  const created = [];
  t.mock.method(db.DanhMuc, 'findByPk', async (_id, options) => { assert.equal(options.transaction, state.transaction); return instance({ MaDanhMuc: 1 }); });
  t.mock.method(db.SanPham, 'findOne', async () => null);
  t.mock.method(db.SanPham, 'create', async (data, options) => { assert.equal(options.transaction, state.transaction); return instance({ ...data, MaSanPham: 1 }); });
  t.mock.method(db.AnhSanPham, 'create', async (data, options) => { assert.equal(options.transaction, state.transaction); created.push(data); return instance(data); });
  const files = [{ buffer, mimetype: 'image/png' }, { buffer, mimetype: 'image/png' }];
  try {
    await products.create({ MaDanhMuc: 1, MaHang: 'AO', TenSanPham: 'Áo' }, files);
    assert.equal(created.length, 2);
    assert.deepEqual(created.map(row => row.MaSanPham), [1, 1]);
    assert.deepEqual(created.map(row => row.ThuTu), [0, 1]);
    assert.equal(state.calls.at(-1), 'commit');
  } finally { for (const row of created) await fs.unlink(upload.managedFile(row.DuongDan)); }
});
test('size reorder validates every ID before writing any order', async t => {
  const state = setup(t);
  let writes = 0;
  t.mock.method(db.KichCo, 'findByPk', async (key, options) => {
    assert.equal(options.transaction, state.transaction);
    return key === 99 ? null : { update: async () => { writes++; } };
  });
  await assert.rejects(sizes.order({ items: [{ MaKichCo: 1, ThuTu: 5 }, { MaKichCo: 99, ThuTu: 0 }] }), { status: 404 });
  assert.equal(writes, 0);
  await assert.rejects(sizes.order({ items: [{ MaKichCo: 1, ThuTu: 0 }, { MaKichCo: 1, ThuTu: 1 }] }), { errorKey: 'DUPLICATE_SIZE_ID' });
  await sizes.order({ items: [{ MaKichCo: 2, ThuTu: 0 }, { MaKichCo: 1, ThuTu: 1 }] });
  assert.equal(writes, 2);
});
test('category parent changes inspect tree only after locking all rows', async t => {
  const state = setup(t);
  t.mock.method(db.DanhMuc, 'findAll', async options => {
    assert.equal(options.transaction, state.transaction);
    assert.equal(options.lock, 'UPDATE');
    assert.deepEqual(options.order, [['MaDanhMuc', 'ASC']]);
    return [instance({ MaDanhMuc: 1, MaDanhMucCha: null }), instance({ MaDanhMuc: 2, MaDanhMucCha: 1 })];
  });
  await assert.rejects(categories.update(1, { MaDanhMucCha: 2 }), { errorKey: 'CATEGORY_CYCLE' });
  assert.equal(state.calls.at(-1), 'rollback');
});
