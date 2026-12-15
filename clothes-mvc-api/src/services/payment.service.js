import crypto from 'node:crypto';
import db from '../database/models';
import { fail } from './serviceSupport';

const PAID_ORDER_STATUSES = ['DA_XAC_NHAN', 'DANG_CHUAN_BI', 'DANG_GIAO', 'DA_GIAO', 'HOAN_THANH'];
const ORDER_NUMBER_PATTERN = /DH\d{8}-?[A-F0-9]{6}/gi;

export function getBankTransferConfig() {
  const bankId = (process.env.BANK_TRANSFER_BANK_ID || '').trim();
  const bankName = (process.env.BANK_TRANSFER_BANK_NAME || '').trim();
  const accountNumber = (process.env.BANK_TRANSFER_ACCOUNT_NUMBER || '').trim();
  const accountName = (process.env.BANK_TRANSFER_ACCOUNT_NAME || '').trim();
  return {
    configured: Boolean(bankId && bankName && accountNumber && accountName),
    bankId,
    bankName,
    accountNumber,
    accountName,
  };
}

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const actual = Buffer.from(a);
  const expected = Buffer.from(b);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function webhookString(value, field, max, { empty = false, nullable = false } = {}) {
  if (value === null && nullable) return null;
  if (typeof value !== 'string' || (!empty && !value.trim()) || value.length > max) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', `${field} is invalid`);
  }
  return value;
}

function webhookInteger(value, field, { min = 0, nullable = false } = {}) {
  if (value === null && nullable) return null;
  if (!Number.isSafeInteger(value) || value < min) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', `${field} is invalid`);
  }
  return value;
}

function validateWebhookPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook payload must be a JSON object');
  }
  if (typeof payload.transactionDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(payload.transactionDate)) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', 'transactionDate is invalid');
  }
  if (!['in', 'out'].includes(payload.transferType)) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', 'transferType is invalid');
  }

  return {
    sepayId: webhookInteger(payload.id, 'id', { min: 1 }),
    gateway: webhookString(payload.gateway, 'gateway', 100),
    transactionDate: payload.transactionDate,
    accountNumber: webhookString(payload.accountNumber, 'accountNumber', 100),
    subAccount: webhookString(payload.subAccount ?? null, 'subAccount', 250, { empty: true, nullable: true }),
    code: webhookString(payload.code ?? null, 'code', 250, { empty: true, nullable: true }),
    content: webhookString(payload.content, 'content', 10000, { empty: true }),
    transferType: payload.transferType,
    transferAmount: webhookInteger(payload.transferAmount, 'transferAmount', { min: 1 }),
    accumulated: webhookInteger(payload.accumulated ?? null, 'accumulated', { nullable: true }),
    description: webhookString(payload.description ?? null, 'description', 10000, { empty: true, nullable: true }),
    referenceCode: webhookString(payload.referenceCode ?? null, 'referenceCode', 255, { empty: true, nullable: true }),
    payload,
  };
}

function extractOrderNumber(transaction) {
  const values = [transaction.code, transaction.content, transaction.description, transaction.referenceCode];
  const matches = new Set();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    for (const match of value.matchAll(ORDER_NUMBER_PATTERN)) {
      const compact = match[0].toUpperCase().replace('-', '');
      matches.add(`${compact.slice(0, 10)}-${compact.slice(10)}`);
    }
  }
  return matches.size === 1 ? [...matches][0] : null;
}

async function confirmOrderFromBankTransfer(order, transaction, receivedAmount, sequelizeTransaction) {
  if (order.TrangThai === 'DA_HUY' ||
      !['CHUYEN_KHOAN', 'SEPAY'].includes(order.PhuongThuc) ||
      order.TrangThai !== 'CHO_THANH_TOAN') {
    return { matched: true, confirmed: PAID_ORDER_STATUSES.includes(order.TrangThai), orderNumber: order.SoDon };
  }

  const amountDue = BigInt(order.TongThanhToan);
  if (receivedAmount < amountDue) {
    return {
      matched: true,
      confirmed: false,
      orderNumber: order.SoDon,
      receivedAmount: receivedAmount.toString(),
    };
  }

  await order.update({
    TrangThai: 'DA_XAC_NHAN',
    PhuongThuc: 'CHUYEN_KHOAN',
  }, { transaction: sequelizeTransaction });
  await db.LichSuDonHang.create({
    MaDonHang: order.MaDonHang,
    TrangThaiCu: 'CHO_THANH_TOAN',
    TrangThaiMoi: 'DA_XAC_NHAN',
    MaNguoiThucHien: order.MaTaiKhoan,
    GhiChu: `Đã tự động xác nhận chuyển khoản ngân hàng (${receivedAmount.toString()}đ nhận được)`,
  }, { transaction: sequelizeTransaction });
  return { matched: true, confirmed: true, orderNumber: order.SoDon };
}

async function receiveWebhook(headers = {}, rawBody) {
  const secret = (process.env.SEPAY_WEBHOOK_SECRET || '').trim();
  if (!secret) fail(503, 'SEPAY_WEBHOOK_NOT_CONFIGURED', 'SEPAY_WEBHOOK_SECRET is not configured');
  const config = getBankTransferConfig();
  if (!config.configured) {
    fail(503, 'BANK_TRANSFER_NOT_CONFIGURED', 'Bank transfer account details are not configured');
  }
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    fail(400, 'INVALID_WEBHOOK_BODY', 'Webhook body is empty or invalid');
  }

  const signature = headers['x-sepay-signature'];
  const timestampHeader = headers['x-sepay-timestamp'];
  if (typeof signature !== 'string' || typeof timestampHeader !== 'string' || !/^\d+$/.test(timestampHeader)) {
    fail(401, 'INVALID_WEBHOOK_SIGNATURE', 'Missing or invalid SePay signature headers');
  }
  const timestamp = Number(timestampHeader);
  if (!Number.isSafeInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    fail(401, 'EXPIRED_WEBHOOK', 'SePay webhook timestamp is outside the allowed window');
  }

  const expected = `sha256=${crypto.createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${timestampHeader}.`), rawBody]))
    .digest('hex')}`;
  if (!constantTimeEquals(signature, expected)) {
    fail(401, 'INVALID_WEBHOOK_SIGNATURE', 'SePay webhook signature does not match');
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    fail(400, 'INVALID_WEBHOOK_BODY', 'Webhook body is not valid JSON');
  }
  const bankTransaction = validateWebhookPayload(payload);
  const isIncomingToConfiguredAccount = bankTransaction.transferType === 'in' &&
    bankTransaction.accountNumber === config.accountNumber;
  const orderNumber = isIncomingToConfiguredAccount ? extractOrderNumber(bankTransaction) : null;

  return db.sequelize.transaction(async sequelizeTransaction => {
    try {
      await db.SePayWebhookTransaction.create({
        ...bankTransaction,
        orderNumber,
      }, { transaction: sequelizeTransaction });
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
        return { duplicate: true, matched: false, confirmed: false };
      }
      throw error;
    }

    if (!orderNumber) return { duplicate: false, matched: false, confirmed: false };

    const order = await db.DonHang.findOne({
      where: { SoDon: orderNumber },
      transaction: sequelizeTransaction,
      lock: sequelizeTransaction.LOCK.UPDATE,
    });
    if (!order) return { duplicate: false, matched: false, confirmed: false };

    const transactions = await db.SePayWebhookTransaction.findAll({
      where: {
        orderNumber,
        accountNumber: config.accountNumber,
        transferType: 'in',
      },
      transaction: sequelizeTransaction,
    });
    const receivedAmount = transactions.reduce(
      (total, item) => total + BigInt(item.transferAmount),
      0n,
    );
    const result = await confirmOrderFromBankTransfer(order, bankTransaction, receivedAmount, sequelizeTransaction);
    return { duplicate: false, ...result };
  });
}

export default { getBankTransferConfig, receiveWebhook };
