const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { start, app } = require('../server');

test('startup authenticates shared model connection before listening', async t => {
  const order = [];
  t.mock.method(db.sequelize, 'authenticate', async () => { order.push('authenticate'); });
  const fakeServer = { once() {} };
  t.mock.method(app, 'listen', (_port, _host, callback) => { order.push('listen'); queueMicrotask(callback); return fakeServer; });
  t.mock.method(console, 'log', () => {});
  assert.equal(await start(), fakeServer);
  assert.deepEqual(order, ['authenticate', 'listen']);
});
test('unavailable database never opens HTTP listener', async t => {
  t.mock.method(db.sequelize, 'authenticate', async () => { throw new Error('database offline'); });
  t.mock.method(app, 'listen', () => assert.fail('Must not listen without DB'));
  await assert.rejects(start(), /database offline/);
});
test('six models map exact tables, PKs and timestamps without implicit columns', () => {
  const names = { DanhMuc: ['danh_muc', 'MaDanhMuc'], KichCo: ['kich_co', 'MaKichCo'], MauSac: ['mau_sac', 'MaMau'], SanPham: ['san_pham', 'MaSanPham'], AnhSanPham: ['anh_san_pham', 'MaAnhSanPham'], BienTheSanPham: ['bien_the_san_pham', 'MaBienThe'] };
  for (const [name, [table, pk]] of Object.entries(names)) {
    assert.equal(db[name].getTableName(), table);
    assert.equal(db[name].primaryKeyAttribute, pk);
    assert.equal(db[name].options.timestamps, false);
    for (const field of ['id', 'createdAt', 'updatedAt', 'deletedAt', 'version']) assert.equal(db[name].rawAttributes[field], undefined);
    assert.equal(db[name].sequelize, db.sequelize);
  }
  assert.equal(db.AnhSanPham.rawAttributes.MaMau, undefined);
  assert.equal(db.BienTheSanPham.rawAttributes.MaAnhSanPham.allowNull, true);
});
test('HTTP malformed JSON, unknown fields, bad IDs and missing media type', async t => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cases = [
    ['/api/admin/colors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' }, 400],
    ['/api/admin/colors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ TenMau: 'X', unexpected: true }) }, 400],
    ['/api/admin/colors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ TenMau: 'x'.repeat(300000) }) }, 413],
    ['/api/admin/categories/12abc', {}, 400],
    ['/api/admin/categories/%ZZ', {}, 400],
    ['/api/admin/products?q=' + 'a'.repeat(181), {}, 400],
    ['/api/admin/products?limit=101', {}, 400],
    ['/api/admin/products?page=0', {}, 400],
    ['/api/admin/colors', { method: 'POST', body: 'text' }, 415],
    ['/not-an-endpoint', {}, 404],
  ];
  for (const [url, options, expected] of cases) {
    const response = await fetch(base + url, options);
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    assert.equal(body.errCode, expected);
    assert.equal(body.data, null);
  }
});
