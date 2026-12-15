const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { app } = require('../server');

test('cart HTTP endpoints: guest session add, stock check, update, remove and clear', async t => {
  const carts = [];
  const items = [];
  let nextCartId = 1;

  const variantRecord = {
    MaBienThe: 2,
    MaSanPham: 3,
    SKU: 'AOTHU-M',
    GiaBan: '300000',
    SoLuongTon: 5,
    DangBan: true,
    SanPham: { MaSanPham: 3, TenSanPham: 'Áo Thun', MaHang: 'AO01', TrangThai: 'DANG_BAN' },
    MauSac: { MaMau: 1, TenMau: 'Đen', MaHex: '#000000' },
    KichCo: { MaKichCo: 2, TenKichCo: 'M' },
    AnhSanPham: { MaAnhSanPham: 5, DuongDan: '/uploads/products/a.png' },
  };

  t.mock.method(db.sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.BienTheSanPham, 'findByPk', async pk => (pk === 2 ? variantRecord : null));
  t.mock.method(db.GioHang, 'findOne', async ({ where }) => {
    const found = carts.find(c =>
      c.TrangThai === where.TrangThai &&
      c.MaTaiKhoan === where.MaTaiKhoan &&
      (where.MaPhienBam === undefined || c.MaPhienBam === where.MaPhienBam));
    return found ? { ...found, async update(p) { Object.assign(found, p); return this; } } : null;
  });
  t.mock.method(db.GioHang, 'create', async data => {
    const row = { MaGioHang: nextCartId++, ...data };
    carts.push(row);
    return { ...row, async update(p) { Object.assign(row, p); return this; } };
  });
  t.mock.method(db.ChiTietGioHang, 'findOne', async ({ where }) => {
    const found = items.find(i => i.MaGioHang === where.MaGioHang && i.MaBienThe === where.MaBienThe);
    return found ? {
      ...found,
      async update(p) { Object.assign(found, p); return this; },
      async destroy() { const idx = items.indexOf(found); if (idx >= 0) items.splice(idx, 1); },
    } : null;
  });
  t.mock.method(db.ChiTietGioHang, 'create', async data => {
    const row = { ...data };
    items.push(row);
    return row;
  });
  t.mock.method(db.ChiTietGioHang, 'findAll', async ({ where }) =>
    items.filter(i => i.MaGioHang === where.MaGioHang).map(i => ({ ...i, BienThe: variantRecord })));
  t.mock.method(db.ChiTietGioHang, 'destroy', async ({ where }) => {
    for (let idx = items.length - 1; idx >= 0; idx--) {
      if (items[idx].MaGioHang === where.MaGioHang && (where.MaBienThe === undefined || items[idx].MaBienThe === where.MaBienThe)) {
        items.splice(idx, 1);
      }
    }
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const session = 'guest-session-123456';

  const call = async (url, method = 'GET', body, withSession = true) => {
    const headers = {};
    if (withSession) headers['X-Cart-Session'] = session;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };

  // Missing session & auth rejected
  assert.equal((await call('/api/cart', 'GET', undefined, false)).status, 400);

  // Empty cart initially
  const empty = await call('/api/cart');
  assert.equal(empty.status, 200);
  assert.equal(empty.body.data.TongSoLuong, 0);

  // Add 2 units
  const added = await call('/api/cart/items', 'POST', { MaBienThe: 2, SoLuong: 2 });
  assert.equal(added.status, 201);
  assert.equal(added.body.data.TongSoLuong, 2);
  assert.equal(added.body.data.TongTienHang, '600000');

  // Exceed stock (2 + 4 > 5) rejected with 409
  const over = await call('/api/cart/items', 'POST', { MaBienThe: 2, SoLuong: 4 });
  assert.equal(over.status, 409);
  assert.equal(over.body.errorKey, 'INSUFFICIENT_STOCK');

  // Update quantity to 4
  const updated = await call('/api/cart/items/2', 'PATCH', { SoLuong: 4 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.TongSoLuong, 4);
  assert.equal(updated.body.data.TongTienHang, '1200000');

  // Remove item
  const removed = await call('/api/cart/items/2', 'DELETE');
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.TongSoLuong, 0);

  // Add again then clear
  await call('/api/cart/items', 'POST', { MaBienThe: 2, SoLuong: 1 });
  const cleared = await call('/api/cart', 'DELETE');
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.data.items.length, 0);
});
