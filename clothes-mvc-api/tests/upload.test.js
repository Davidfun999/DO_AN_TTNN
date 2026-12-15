const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
process.env.UPLOAD_DIR = `.tmp/upload-tests-${process.pid}`;
process.env.MAX_IMAGE_BYTES = '4096';
process.env.MAX_IMAGE_FILES = '2';
process.env.MAX_IMAGE_PIXELS = '100';
const upload = require('../src/services/image.service');
const db = require('../src/database/models');
const { app } = require('../server');

async function png() { return sharp({ create: { width: 2, height: 2, channels: 3, background: '#f00' } }).png().toBuffer(); }
const file = buffer => ({ buffer, mimetype: 'image/png', originalname: '../../bad.exe' });

test('decode, random server filename, publish and cleanup', async () => {
  const prepared = await upload.prepareImages([file(await png())]);
  try {
    assert.match(prepared[0].url, /^\/uploads\/products\/[a-f0-9-]+\.png$/);
    assert.equal((await sharp(prepared[0].staged).metadata()).width, 2);
    await upload.publishImages(prepared);
    await assert.rejects(fs.access(prepared[0].staged));
    await fs.access(prepared[0].final);
  } finally { await upload.cleanupNew(prepared); }
});
test('invalid MIME, forged file, corrupt tail, excess bytes and pixels are rejected', async () => {
  await assert.rejects(upload.prepareImages([{ ...file(await png()), mimetype: 'image/svg+xml' }]), { status: 415 });
  await assert.rejects(upload.prepareImages([file(Buffer.from('not an image'))]), { errorKey: 'INVALID_IMAGE' });
  const buffer = await png();
  await assert.rejects(upload.prepareImages([file(buffer.subarray(0, buffer.length - 20))]), { status: 422 });
  await assert.rejects(upload.prepareImages([file(Buffer.alloc(4097))]), { status: 413 });
  const large = await sharp({ create: { width: 11, height: 10, channels: 3, background: '#fff' } }).png().toBuffer();
  await assert.rejects(upload.prepareImages([file(large)]), { status: 422 });
});
test('one invalid file removes every staged file in the request', async () => {
  const staging = path.resolve(__dirname, '../.tmp/products');
  const before = await fs.readdir(staging);
  await assert.rejects(upload.prepareImages([file(await png()), file(Buffer.from('bad'))]), { status: 422 });
  assert.deepEqual(await fs.readdir(staging), before);
});
test('failed transaction rolls back and removes newly published files', async t => {
  let rolledBack = false;
  const transaction = { rollback: async () => { rolledBack = true; }, commit: async () => assert.fail('No commit on failure') };
  t.mock.method(db.sequelize, 'transaction', async () => transaction);
  const prepared = await upload.prepareImages([file(await png())]);
  await assert.rejects(upload.fileTransaction(prepared, async () => {
    await upload.publishImages(prepared);
    throw new Error('injected DB failure');
  }), /injected/);
  assert.equal(rolledBack, true);
  await assert.rejects(fs.access(prepared[0].final));
});
test('ambiguous commit retains files until reconciliation', async t => {
  const transaction = { commit: async () => { throw new Error('lost acknowledgement'); }, rollback: async () => assert.fail('Cannot assert rollback after COMMIT') };
  t.mock.method(db.sequelize, 'transaction', async () => transaction);
  t.mock.method(console, 'error', () => {});
  const prepared = await upload.prepareImages([file(await png())]);
  try {
    await assert.rejects(upload.fileTransaction(prepared, async () => upload.publishImages(prepared)), /acknowledgement/);
    await fs.access(prepared[0].final);
  } finally { await upload.cleanupNew(prepared); }
});
test('cleanup failure after commit preserves success and old file', async t => {
  const prepared = await upload.prepareImages([file(await png())]);
  await upload.publishImages(prepared);
  t.mock.method(db.sequelize, 'transaction', async () => ({ commit: async () => {}, rollback: async () => assert.fail('Already committed') }));
  t.mock.method(db.AnhSanPham, 'count', async () => { throw new Error('DB unavailable for cleanup'); });
  t.mock.method(console, 'error', () => {});
  try {
    assert.equal(await upload.fileTransaction([], async (_transaction, old) => { old.push(prepared[0].url); return 'saved'; }), 'saved');
    await fs.access(prepared[0].final);
  } finally { await upload.cleanupNew(prepared); }
});
test('multipart contracts and committed-file gate return JSON errors', async t => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  t.mock.method(db.AnhSanPham, 'findOne', async () => null);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const submit = async (form, expected, route = '/api/admin/products') => {
    const response = await fetch(origin + route, { method: 'POST', body: form });
    assert.equal(response.status, expected, await response.text());
  };
  const empty = new FormData();
  empty.set('MaDanhMuc', '1'); empty.set('MaHang', 'A'); empty.set('TenSanPham', 'Áo');
  await submit(empty, 422);
  const tooMany = new FormData();
  for (let i = 0; i < 3; i++) tooMany.append('images', new Blob([await png()], { type: 'image/png' }), 'a.png');
  await submit(tooMany, 413);
  const oversized = new FormData();
  oversized.append('images', new Blob([Buffer.alloc(4097)], { type: 'image/png' }), 'big.png');
  await submit(oversized, 413);
  const wrongField = new FormData();
  wrongField.append('file', new Blob([await png()], { type: 'image/png' }), 'a.png');
  await submit(wrongField, 400);
  const variant = new FormData();
  variant.append('images', new Blob([await png()], { type: 'image/png' }), 'a.png');
  await submit(variant, 415, '/api/admin/products/1/variants');
  const malformed = await fetch(origin + '/api/admin/products', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data' }, body: 'invalid' });
  assert.equal(malformed.status, 400);
  const prepared = await upload.prepareImages([file(await png())]);
  try {
    await upload.publishImages(prepared);
    const hidden = await fetch(origin + prepared[0].url);
    assert.equal(hidden.status, 404);
    assert.equal((await hidden.json()).data, null);
  } finally { await upload.cleanupNew(prepared); }
});
test('file paths cannot leave the managed directory', () => {
  for (const url of ['/uploads/products/../secret', '/etc/passwd', 'https://other/image.png', '/uploads/products/%2e%2e.png']) assert.equal(upload.managedFile(url), null);
});
