const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const support = require('../src/services/serviceSupport');
const { checkParent } = require('../src/services/danhMucService');
const colors = require('../src/services/mauSacService').default;
const variants = require('../src/services/bienTheService').default;
const products = require('../src/services/sanPhamService').default;
const db = require('../src/database/models');

test('IDs and integers reject coercion, suffixes, overflow, decimals and negatives', () => {
  for (const value of ['12abc', '1.5', '-1', '', null, true, [], {}, '2147483648', NaN]) assert.throws(() => support.id(value), { status: 400 });
  assert.equal(support.id('2147483647'), 2147483647);
  assert.equal(support.integer('4294967295', 'PhienBan', { max: 4294967295 }), 4294967295);
  assert.throws(() => support.integer('4294967296', 'PhienBan', { max: 4294967295 }), { status: 422 });
});
test('booleans distinguish JSON values from multipart strings', () => {
  for (const value of [false, 0]) assert.equal(support.boolean(value, 'flag'), false);
  for (const value of ['false', '0']) {
    assert.equal(support.boolean(value, 'flag', true), false);
    assert.throws(() => support.boolean(value, 'flag'), { status: 422 });
  }
  for (const value of [null, {}, 'yes', 2]) assert.throws(() => support.boolean(value, 'flag', true));
});
test('price preserves DECIMAL(18,0) exactly and rejects numeric JSON', () => {
  assert.equal(support.money('999999999999999999'), '999999999999999999');
  assert.equal(support.money('0000'), '0');
  for (const value of [999999999999999999, '1000000000000000000', '-1', '1.2', '1e3', null]) assert.throws(() => support.money(value), { errorKey: 'INVALID_PRICE' });
});
test('whitelist, missing fields, blank names and null semantics', () => {
  assert.throws(() => support.fields({ SoLuongTon: 1 }, ['SKU']), { status: 400 });
  assert.throws(() => support.fields({}, ['SKU'], ['SKU']), { status: 422 });
  assert.throws(() => support.string('  ', 'TenMau', 60));
  assert.throws(() => support.string('x'.repeat(61), 'TenMau', 60));
  assert.equal(support.string(null, 'MoTa', 100, { nullable: true }), null);
  assert.equal(support.string(' Đỏ ', 'TenMau', 60), 'Đỏ');
});
test('pagination and literal LIKE escaping reject invalid inputs', () => {
  assert.deepEqual(support.pagination({}), { page: 1, limit: 20, offset: 0 });
  assert.throws(() => support.pagination({ limit: '101' }), { status: 400 });
  assert.throws(() => support.queryFields({ q: ['a', 'b'] }, ['q']), { status: 400 });
  assert.equal(support.searchWhere('%_\\', ['SKU'])[Op.or][0].SKU[Op.like], '%\\%\\_\\\\%');
});
test('category cycle validation traverses all ancestors', () => {
  const rows = [{ MaDanhMuc: 1, MaDanhMucCha: null }, { MaDanhMuc: 2, MaDanhMucCha: 1 }, { MaDanhMuc: 3, MaDanhMucCha: 2 }];
  assert.throws(() => checkParent(rows, 1, 1), { errorKey: 'CATEGORY_CYCLE' });
  assert.throws(() => checkParent(rows, 1, 3), { errorKey: 'CATEGORY_CYCLE' });
  assert.throws(() => checkParent(rows, 1, 99), { status: 422 });
  checkParent(rows, 3, null);
});
test('stopped variants still block image deletion; last active image cannot be removed', () => {
  const image = { MaAnhSanPham: 1, DangSuDung: true };
  assert.throws(() => support.imageCanBeRemoved(image, [image], [{ MaAnhSanPham: 1, DangBan: false }]), { errorKey: 'IMAGE_IN_USE' });
  assert.throws(() => support.imageCanBeRemoved(image, [image, { DangSuDung: false }], []), { errorKey: 'LAST_ACTIVE_IMAGE' });
  assert.throws(() => support.validImage([{ MaAnhSanPham: 2, DangSuDung: false }], 2), { errorKey: 'INVALID_VARIANT_IMAGE' });
  assert.throws(() => support.validImage([image], 2), { status: 422 });
  assert.throws(() => support.checkVersion({ PhienBan: 1 }, 0), { errorKey: 'STALE_VERSION' });
});
test('services reject invalid fields before any persistence', async t => {
  t.mock.method(db.sequelize, 'transaction', () => { throw new Error('Must not reach DB'); });
  await assert.rejects(colors.create({ TenMau: 'Red', MaHex: '#GG0000' }), { errorKey: 'INVALID_HEX' });
  await assert.rejects(variants.update(1, 1, { SoLuongTon: 3, PhienBan: 0 }), { errorKey: 'UNKNOWN_FIELD' });
  await assert.rejects(variants.create(1, { SKU: 'X', MaMau: 1, MaKichCo: 1, MaAnhSanPham: 1, GiaBan: '0', SoLuongTon: 0 }), { errorKey: 'UNKNOWN_FIELD' });
  await assert.rejects(products.create({ MaDanhMuc: 1, MaHang: 'A', TenSanPham: 'Áo' }, []), { errorKey: 'IMAGE_REQUIRED' });
});
test('error responses sanitize SQL, stack and connection details', () => {
  const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  support.errorResponse(response, { name: 'SequelizeUniqueConstraintError', original: { sqlMessage: 'secret query uq_variant_sku' } });
  assert.equal(response.code, 409);
  assert.equal(response.body.errorKey, 'DUPLICATE_SKU');
  assert.doesNotMatch(JSON.stringify(response.body), /secret query/);
  support.errorResponse(response, { name: 'SequelizeConnectionRefusedError' });
  assert.equal(response.code, 503);
});
