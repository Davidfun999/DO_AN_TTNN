const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const applicationDatabase = process.env.DB_NAME || 'clothes_mvc';
const writeTests = process.env.TEST_DB_WRITE === 'true';
if (writeTests) {
  if (!process.env.TEST_DB_NAME || process.env.TEST_DB_NAME === applicationDatabase || !/^[a-zA-Z0-9_]+$/.test(process.env.TEST_DB_NAME)) {
    throw new Error('Write tests require TEST_DB_NAME pointing to a separately prepared database, different from DB_NAME');
  }
  process.env.DB_NAME = process.env.TEST_DB_NAME;
  process.env.UPLOAD_DIR = `.tmp/integration-${process.pid}`;
}
const db = require('../src/database/models');
const { app } = require('../server');

test('existing MySQL schema and HTTP integration (read-only by default)', async t => {
  await db.sequelize.authenticate();
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await db.sequelize.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, method = 'GET', body, expected = 200) => {
    const multipart = body instanceof FormData;
    const response = await fetch(origin + route, { method, ...(body === undefined ? {} : multipart ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    const result = await response.json();
    assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(result)}`);
    assert.equal(result.errCode, expected < 400 ? 0 : expected);
    return result;
  };
  const models = ['DanhMuc', 'KichCo', 'MauSac', 'SanPham', 'AnhSanPham', 'BienTheSanPham'];
  const countsBefore = await Promise.all(models.map(name => db[name].count()));
  await t.test('models select all columns from the six existing tables', async () => {
    for (const name of models) {
      await db[name].findAll({ limit: 1 });
      const [rows] = await db.sequelize.query(`SHOW CREATE TABLE \`${db[name].getTableName()}\``);
      assert.match(rows[0]['Create Table'], /ENGINE=InnoDB/i);
    }
    const [rows] = await db.sequelize.query('SHOW CREATE TABLE bien_the_san_pham');
    assert.match(rows[0]['Create Table'], /FOREIGN KEY \(`MaAnhSanPham`, `MaSanPham`\)/);
  });
  await t.test('health, categories/tree, sizes, colors and product pagination', async () => {
    assert.equal((await request('/api/health')).data.database, 'connected');
    for (const route of ['categories', 'sizes', 'colors', 'products']) {
      const result = await request(`/api/admin/${route}?limit=1`);
      assert.ok(Array.isArray(result.data));
      assert.ok(result.data.length <= 1);
      assert.equal(result.meta.limit, 1);
    }
    assert.ok(Array.isArray((await request('/api/admin/categories/tree')).data));
    const found = await request('/api/admin/products?q=%25%5F');
    assert.ok(Array.isArray(found.data));
  });
  await t.test('missing product image and wrong variant content type reject without writes', async () => {
    const form = new FormData();
    form.set('MaDanhMuc', '1'); form.set('MaHang', 'INVALID-NO-IMAGE'); form.set('TenSanPham', 'Missing image');
    assert.equal((await request('/api/admin/products', 'POST', form, 422)).errorKey, 'IMAGE_REQUIRED');
    const multipart = new FormData(); multipart.set('SKU', 'wrong-contract');
    await request('/api/admin/products/1/variants', 'POST', multipart, 415);
    await request('/api/admin/products/1/variants/1', 'PATCH', { SoLuongTon: 1, PhienBan: 0 }, 400);
  });
  await t.test('read-only smoke does not change row counts', async () => {
    assert.deepEqual(await Promise.all(models.map(name => db[name].count())), countsBefore);
  });

  await t.test('full CRUD, rollback and concurrency on separately prepared test DB', { skip: !writeTests }, async t => {
    const prefix = `test-${randomUUID().slice(0, 8)}`;
    const base = '/api/admin';
    const categoryIds = [], sizeIds = [], colorIds = [], productIds = [];
    const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#e33' } }).png().toBuffer();
    const formImages = (count = 1, field = 'images') => {
      const form = new FormData();
      for (let i = 0; i < count; i++) form.append(field, new Blob([bytes], { type: 'image/png' }), `image-${i}.png`);
      return form;
    };
    // Fixtures are created only through the public API, never by migration/seeding or direct SQL.
    // Cleanup deletes only IDs created by this test, with current versions and normal FK rules.
    t.after(async () => {
      for (const productId of productIds.reverse()) {
        const listed = await request(`${base}/products/${productId}/variants?limit=100`);
        for (const variant of listed.data) await request(`${base}/products/${productId}/variants/${variant.MaBienThe}?PhienBan=${variant.PhienBan}`, 'DELETE');
        await request(`${base}/products/${productId}`, 'DELETE');
      }
      for (const colorId of colorIds) await request(`${base}/colors/${colorId}`, 'DELETE');
      for (const sizeId of sizeIds) await request(`${base}/sizes/${sizeId}`, 'DELETE');
      for (const categoryId of categoryIds.reverse()) await request(`${base}/categories/${categoryId}`, 'DELETE');
    });
    const category = (await request(`${base}/categories`, 'POST', { TenDanhMuc: prefix }, 201)).data;
    categoryIds.push(category.MaDanhMuc);
    const childCategory = (await request(`${base}/categories`, 'POST', { TenDanhMuc: prefix + '-child', MaDanhMucCha: category.MaDanhMuc }, 201)).data;
    categoryIds.push(childCategory.MaDanhMuc);
    const color = (await request(`${base}/colors`, 'POST', { TenMau: prefix, MaHex: '#aaBBcc' }, 201)).data;
    colorIds.push(color.MaMau);
    const size = (await request(`${base}/sizes`, 'POST', { TenKichCo: prefix }, 201)).data;
    sizeIds.push(size.MaKichCo);
    const secondSize = (await request(`${base}/sizes`, 'POST', { TenKichCo: prefix + '-2' }, 201)).data;
    sizeIds.push(secondSize.MaKichCo);
    const makeProduct = async suffix => {
      const form = formImages(2);
      form.set('MaDanhMuc', String(category.MaDanhMuc)); form.set('MaHang', prefix + suffix); form.set('TenSanPham', 'Áo kiểm thử');
      const product = (await request(`${base}/products`, 'POST', form, 201)).data;
      productIds.push(product.MaSanPham);
      return product;
    };
    const product = await makeProduct('-A');
    const otherProduct = await makeProduct('-B');
    const p = `${base}/products/${product.MaSanPham}`;
    const imageId = product.Anhs[0].MaAnhSanPham;
    const otherImage = product.Anhs[1].MaAnhSanPham;
    const variantBody = { MaMau: color.MaMau, MaKichCo: size.MaKichCo, MaAnhSanPham: imageId, SKU: prefix + '-SKU', GiaBan: '999999999999999999' };
    let variant;

    await t.test('product plus images, full precision price and selected image', async () => {
      assert.equal(product.Anhs.length, 2);
      assert.equal(product.HoTroThuDo, false);
      const preview = await fetch(origin + product.Anhs[0].DuongDan);
      assert.equal(preview.status, 200); await preview.arrayBuffer();
      variant = (await request(`${p}/variants`, 'POST', variantBody, 201)).data;
      assert.equal(variant.GiaBan, '999999999999999999');
      assert.equal(variant.SoLuongTon, 0); assert.equal(variant.PhienBan, 0);
      await request(`${p}/variants`, 'POST', { ...variantBody, SKU: prefix + '-foreign', MaAnhSanPham: otherProduct.Anhs[0].MaAnhSanPham }, 422);
      await request(`${p}/images/${otherProduct.Anhs[0].MaAnhSanPham}/status`, 'PATCH', { DangSuDung: false }, 404);
      await request(`${base}/products/${otherProduct.MaSanPham}/variants/${variant.MaBienThe}`, 'PATCH', { GiaBan: '0', PhienBan: 0 }, 404);
    });
    await t.test('duplicate code, SKU and option tuple; stopped references block deletion', async () => {
      const duplicate = formImages();
      duplicate.set('MaDanhMuc', String(category.MaDanhMuc)); duplicate.set('MaHang', product.MaHang); duplicate.set('TenSanPham', 'Duplicate');
      await request(`${base}/products`, 'POST', duplicate, 409);
      await request(`${p}/variants`, 'POST', { ...variantBody, MaKichCo: secondSize.MaKichCo }, 409);
      await request(`${p}/variants`, 'POST', { ...variantBody, SKU: prefix + '-duplicate-options' }, 409);
      variant = (await request(`${p}/variants/${variant.MaBienThe}/status`, 'PATCH', { DangBan: false, PhienBan: variant.PhienBan })).data;
      for (const [route, method, body] of [[`${p}/images/${imageId}`, 'DELETE'], [`${p}/images/${imageId}/status`, 'PATCH', { DangSuDung: false }], [`${base}/colors/${color.MaMau}`, 'DELETE'], [`${base}/sizes/${size.MaKichCo}`, 'DELETE'], [p, 'DELETE']]) await request(route, method, body, 409);
    });
    await t.test('shared image confirmation and replacement preserve image ID', async () => {
      await request(`${p}/variants`, 'POST', { ...variantBody, SKU: prefix + '-second', MaKichCo: secondSize.MaKichCo }, 201);
      const response = await request(`${p}/images/${imageId}/file`, 'PATCH', formImages(1, 'image'), 409);
      assert.equal(response.details.SoBienTheSuDung, 2);
      const form = formImages(1, 'image'); form.set('XacNhanAnhHuong', 'true');
      const replaced = (await request(`${p}/images/${imageId}/file`, 'PATCH', form)).data;
      assert.equal(replaced.MaAnhSanPham, imageId);
      assert.notEqual(replaced.DuongDan, product.Anhs[0].DuongDan);
    });
    await t.test('exactly one concurrent update with the same version succeeds', async () => {
      const results = await Promise.all(['10', '20'].map(GiaBan => fetch(origin + `${p}/variants/${variant.MaBienThe}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ GiaBan, PhienBan: variant.PhienBan }),
      }).then(async response => { await response.json(); return response.status; })));
      assert.deepEqual(results.sort(), [200, 409]);
      variant = (await request(`${p}/variants/${variant.MaBienThe}`)).data;
    });
    await t.test('category cycles and linked deletion; invalid size reorder is atomic', async () => {
      await request(`${base}/categories/${category.MaDanhMuc}`, 'PATCH', { MaDanhMucCha: childCategory.MaDanhMuc }, 422);
      await request(`${base}/categories/${category.MaDanhMuc}`, 'DELETE', undefined, 409);
      await request(`${base}/sizes/order`, 'PATCH', { items: [{ MaKichCo: size.MaKichCo, ThuTu: 99 }, { MaKichCo: 2147483647, ThuTu: 0 }] }, 404);
      assert.equal((await request(`${base}/sizes/${size.MaKichCo}`)).data.ThuTu, size.ThuTu);
      assert.equal((await request(`${base}/colors/${color.MaMau}`)).data.MaHex, '#AABBCC');
    });
    await t.test('invalid multi-image request rolls back without product rows', async () => {
      const form = formImages();
      form.append('images', new Blob(['not an image'], { type: 'image/png' }), 'forged.png');
      form.set('MaDanhMuc', String(category.MaDanhMuc)); form.set('MaHang', prefix + '-bad'); form.set('TenSanPham', 'Invalid');
      await request(`${base}/products`, 'POST', form, 422);
      assert.equal((await request(`${base}/products?q=${prefix}-bad`)).meta.total, 0);
    });
    await t.test('pagination count is unaffected by multiple images and variants', async () => {
      const result = await request(`${base}/products?q=${prefix}&limit=1`);
      assert.equal(result.meta.total, 2); assert.equal(result.data.length, 1);
    });
    await t.test('concurrent final-image deletes keep one active image', async () => {
      const results = await Promise.all(otherProduct.Anhs.map(image => fetch(origin + `${base}/products/${otherProduct.MaSanPham}/images/${image.MaAnhSanPham}`, { method: 'DELETE' }).then(async response => { await response.json(); return response.status; })));
      assert.deepEqual(results.sort(), [200, 409]);
      assert.equal((await request(`${base}/products/${otherProduct.MaSanPham}/images?selectable=true`)).meta.total, 1);
    });
    await t.test('choosing versus disabling an image preserves the active-image invariant', async () => {
      const results = await Promise.all([
        fetch(origin + `${p}/variants/${variant.MaBienThe}/image`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ MaAnhSanPham: otherImage, PhienBan: variant.PhienBan }) }),
        fetch(origin + `${p}/images/${otherImage}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ DangSuDung: false }) }),
      ]);
      for (const response of results) { assert.ok([200, 409, 422].includes(response.status)); await response.json(); }
      const rows = (await request(`${p}/variants`)).data;
      for (const row of rows) assert.equal(row.AnhSanPham.DangSuDung, true);
    });
  });
});
