const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const db = require('../src/database/models');
const { app } = require('../server');
const orderService = require('../src/services/orderService').default;

const BANK_ENV = [
  'BANK_TRANSFER_BANK_ID',
  'BANK_TRANSFER_BANK_NAME',
  'BANK_TRANSFER_ACCOUNT_NUMBER',
  'BANK_TRANSFER_ACCOUNT_NAME',
  'SEPAY_WEBHOOK_SECRET',
];

function configureBankTransfer(t) {
  const previous = Object.fromEntries(BANK_ENV.map(key => [key, process.env[key]]));
  Object.assign(process.env, {
    BANK_TRANSFER_BANK_ID: 'VCB',
    BANK_TRANSFER_BANK_NAME: 'Vietcombank',
    BANK_TRANSFER_ACCOUNT_NUMBER: '0123456789',
    BANK_TRANSFER_ACCOUNT_NAME: 'CLOTHES STORE',
    SEPAY_WEBHOOK_SECRET: 'webhook-test-secret',
  });
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

async function createServer(t) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  return `http://127.0.0.1:${server.address().port}`;
}

function signedHeaders(secret, rawBody, timestamp = String(Math.floor(Date.now() / 1000))) {
  return {
    timestamp,
    signature: `sha256=${crypto.createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex')}`,
  };
}

test('bank-transfer config exposes account details without webhook secrets', async t => {
  configureBankTransfer(t);
  const base = await createServer(t);
  const response = await fetch(`${base}/api/payments/bank-transfer/config`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.configured, true);
  assert.equal(body.data.bankId, 'VCB');
  assert.equal(body.data.bankName, 'Vietcombank');
  assert.equal(body.data.accountNumber, '0123456789');
  assert.equal(body.data.accountName, 'CLOTHES STORE');
  assert.equal(JSON.stringify(body).includes('webhook-test-secret'), false);
});

test('bank-transfer orders require account configuration and gateway checkout is disabled', async t => {
  const previous = Object.fromEntries(BANK_ENV.slice(0, 4).map(key => [key, process.env[key]]));
  for (const key of BANK_ENV.slice(0, 4)) delete process.env[key];
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  await assert.rejects(
    orderService.placeOrder(12, { PhuongThuc: 'CHUYEN_KHOAN' }),
    error => error.status === 503 && error.errorKey === 'BANK_TRANSFER_NOT_CONFIGURED',
  );
  await assert.rejects(
    orderService.placeOrder(12, { PhuongThuc: 'SEPAY' }),
    error => error.status === 422 && error.errorKey === 'INVALID_PAYMENT_METHOD',
  );

  const base = await createServer(t);
  const oldCheckout = await fetch(`${base}/api/payments/sepay/checkout`, { method: 'POST' });
  assert.equal(oldCheckout.status, 404);
});

test('signed incoming transfers match orders, accumulate partial payments, and confirm once', async t => {
  configureBankTransfer(t);
  const order = {
    MaDonHang: 101,
    MaTaiKhoan: 12,
    SoDon: 'DH20261212-ABC123',
    PhuongThuc: 'CHUYEN_KHOAN',
    TrangThai: 'CHO_THANH_TOAN',
    TongThanhToan: '300000',
    async update(patch) {
      Object.assign(this, patch);
      return this;
    },
  };
  const saved = [];
  const histories = [];
  t.mock.method(db.sequelize, 'transaction', async callback => callback({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.DonHang, 'findOne', async ({ where }) => where.SoDon === order.SoDon ? order : null);
  t.mock.method(db.LichSuDonHang, 'create', async history => {
    histories.push(history);
    return history;
  });
  t.mock.method(db.SePayWebhookTransaction, 'create', async transaction => {
    if (saved.some(item => item.sepayId === transaction.sepayId)) {
      const error = new Error('Duplicate SePay transaction');
      error.name = 'SequelizeUniqueConstraintError';
      throw error;
    }
    saved.push(transaction);
    return transaction;
  });
  t.mock.method(db.SePayWebhookTransaction, 'findAll', async ({ where }) =>
    saved.filter(item =>
      item.orderNumber === where.orderNumber &&
      item.accountNumber === where.accountNumber &&
      item.transferType === where.transferType));

  const base = await createServer(t);
  const send = async (payload, timestamp = String(Math.floor(Date.now() / 1000)), signature) => {
    const rawBody = JSON.stringify(payload);
    const signed = signedHeaders(process.env.SEPAY_WEBHOOK_SECRET, rawBody, timestamp);
    const response = await fetch(`${base}/api/payments/sepay/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sepay-timestamp': timestamp,
        'x-sepay-signature': signature || signed.signature,
      },
      body: rawBody,
    });
    return { status: response.status, body: await response.json(), rawBody };
  };
  const payload = (id, amount, overrides = {}) => ({
    id,
    gateway: 'Vietcombank',
    transactionDate: '2026-12-12 11:08:33',
    accountNumber: '0123456789',
    subAccount: '',
    code: order.SoDon,
    content: `Thanh toan don ${order.SoDon}`,
    transferType: 'in',
    transferAmount: amount,
    accumulated: 105000000,
    referenceCode: `FT-${id}`,
    ...overrides,
  });

  const partial = await send(payload(92704, 100000));
  assert.equal(partial.status, 200);
  assert.deepEqual(partial.body, { success: true });
  assert.equal(order.TrangThai, 'CHO_THANH_TOAN');
  assert.equal(saved[0].orderNumber, order.SoDon);

  const finalPart = await send(payload(92705, 200000));
  assert.equal(finalPart.status, 200);
  assert.deepEqual(finalPart.body, { success: true });
  assert.equal(order.TrangThai, 'DA_XAC_NHAN');
  assert.equal(order.PhuongThuc, 'CHUYEN_KHOAN');
  assert.equal(histories.length, 1);

  const duplicate = await send(payload(92705, 200000));
  assert.equal(duplicate.status, 200);
  assert.deepEqual(duplicate.body, { success: true });
  assert.equal(saved.length, 2);
  assert.equal(histories.length, 1);

  const wrongAccount = await send(payload(92706, 300000, { accountNumber: '9999999999' }));
  assert.equal(wrongAccount.status, 200);
  assert.deepEqual(wrongAccount.body, { success: true });
  assert.equal(order.TrangThai, 'DA_XAC_NHAN');

  const badSignature = await send(payload(92707, 300000), undefined, 'sha256=invalid');
  assert.equal(badSignature.status, 401);
  assert.equal(saved.length, 3);

  const oldTimestamp = String(Math.floor(Date.now() / 1000) - 301);
  const expired = await send(payload(92708, 300000), oldTimestamp);
  assert.equal(expired.status, 401);
  assert.equal(saved.length, 3);
});

test('outgoing transfers and unmatched references never confirm an order', async t => {
  configureBankTransfer(t);
  let saved = [];
  t.mock.method(db.sequelize, 'transaction', async callback => callback({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.DonHang, 'findOne', async () => null);
  t.mock.method(db.SePayWebhookTransaction, 'create', async transaction => {
    saved.push(transaction);
    return transaction;
  });
  t.mock.method(db.SePayWebhookTransaction, 'findAll', async () => []);

  const base = await createServer(t);
  const payload = {
    id: 92800,
    gateway: 'Vietcombank',
    transactionDate: '2026-12-12 11:08:33',
    accountNumber: '0123456789',
    content: 'No matching order',
    transferType: 'out',
    transferAmount: 100000,
  };
  const rawBody = JSON.stringify(payload);
  const signed = signedHeaders(process.env.SEPAY_WEBHOOK_SECRET, rawBody);
  const response = await fetch(`${base}/api/payments/sepay/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-sepay-timestamp': signed.timestamp,
      'x-sepay-signature': signed.signature,
    },
    body: rawBody,
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, { success: true });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].orderNumber, null);
});
