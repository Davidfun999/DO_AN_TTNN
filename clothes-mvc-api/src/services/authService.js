import crypto from 'node:crypto';
import { Op } from 'sequelize';
import db from '../database/models';
import { fail, fields, own, string, unique } from './serviceSupport';

const DEFAULT_JWT_SECRET = 'clothes-dev-jwt-secret-change-in-production';
const DEFAULT_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,60}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+\-\s().]{8,20}$/;

function jwtSecret() {
  return process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
}

function jwtExpiresInSeconds() {
  const raw = Number(process.env.JWT_EXPIRES_IN_SECONDS || DEFAULT_EXPIRES_IN_SECONDS);
  return Number.isSafeInteger(raw) && raw > 0 ? raw : DEFAULT_EXPIRES_IN_SECONDS;
}

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex || hashHex.length % 2 !== 0) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, salt);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signToken(account) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({
    sub: account.MaTaiKhoan,
    username: account.TenDangNhap,
    role: account.VaiTro?.TenMa || null,
    iat: now,
    exp: now + jwtExpiresInSeconds(),
  }));
  const signature = crypto
    .createHmac('sha256', jwtSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string') fail(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
  const parts = token.split('.');
  if (parts.length !== 3) fail(401, 'INVALID_TOKEN', 'Phiên đăng nhập không hợp lệ');
  const [headerPart, payloadPart, signaturePart] = parts;
  const expectedSig = crypto
    .createHmac('sha256', jwtSecret())
    .update(`${headerPart}.${payloadPart}`)
    .digest('base64url');
  const a = Buffer.from(signaturePart);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    fail(401, 'INVALID_TOKEN', 'Phiên đăng nhập không hợp lệ');
  }
  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadPart));
  } catch {
    fail(401, 'INVALID_TOKEN', 'Phiên đăng nhập không hợp lệ');
  }
  if (!payload || !Number.isSafeInteger(payload.sub) || payload.sub < 1) {
    fail(401, 'INVALID_TOKEN', 'Phiên đăng nhập không hợp lệ');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
    fail(401, 'TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn; vui lòng đăng nhập lại');
  }
  return payload;
}

function validateUsername(value) {
  const cleaned = string(value, 'TenDangNhap', 60);
  if (!USERNAME_PATTERN.test(cleaned)) {
    fail(422, 'INVALID_USERNAME', 'TenDangNhap phải từ 3–60 ký tự, chỉ gồm chữ, số và . _ -', 'TenDangNhap');
  }
  return cleaned;
}

function validateEmail(value) {
  const cleaned = string(value, 'Email', 150).toLowerCase();
  if (!EMAIL_PATTERN.test(cleaned)) {
    fail(422, 'INVALID_EMAIL', 'Email không đúng định dạng', 'Email');
  }
  return cleaned;
}

function validatePhone(value) {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = string(value, 'SoDienThoai', 20);
  if (!PHONE_PATTERN.test(cleaned)) {
    fail(422, 'INVALID_PHONE', 'SoDienThoai phải dài 8–20 ký tự và chỉ gồm số hoặc ký tự điện thoại hợp lệ', 'SoDienThoai');
  }
  return cleaned;
}

function validatePassword(value, field = 'MatKhau') {
  if (typeof value !== 'string' || value.length < 6 || value.length > 128) {
    fail(422, 'INVALID_PASSWORD', `${field} phải từ 6 đến 128 ký tự`, field);
  }
  return value;
}

export function formatUser(account) {
  const plain = account.get ? account.get({ plain: true }) : account;
  return {
    MaTaiKhoan: plain.MaTaiKhoan,
    MaVaiTro: plain.MaVaiTro,
    TenDangNhap: plain.TenDangNhap,
    HoTen: plain.HoTen,
    Email: plain.Email,
    SoDienThoai: plain.SoDienThoai ?? null,
    TrangThai: plain.TrangThai,
    NgayTao: plain.NgayTao,
    VaiTro: plain.VaiTro ? {
      MaVaiTro: plain.VaiTro.MaVaiTro,
      TenMa: plain.VaiTro.TenMa,
      TenVaiTro: plain.VaiTro.TenVaiTro,
    } : null,
  };
}

export async function authenticateRequest(req) {
  const header = req.headers?.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) fail(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập');
  const payload = verifyToken(match[1].trim());
  const account = await db.TaiKhoan.findByPk(payload.sub, {
    include: [{ model: db.VaiTro, as: 'VaiTro' }],
  });
  if (!account) fail(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại hoặc đã bị xóa');
  if (account.TrangThai !== 'HOAT_DONG') {
    fail(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa hoặc ngừng hoạt động');
  }
  return account;
}

export async function requireRoles(req, allowedRoles = []) {
  const account = await authenticateRequest(req);
  const roleCode = account.VaiTro?.TenMa;
  if (!allowedRoles.includes(roleCode)) {
    fail(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này');
  }
  return account;
}

async function resolveCustomerRole(transaction) {
  const [role] = await db.VaiTro.findOrCreate({
    where: { TenMa: 'KHACH_HANG' },
    defaults: { TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' },
    transaction,
  });
  return role;
}

async function register(body) {
  const data = fields(body, ['TenDangNhap', 'HoTen', 'Email', 'SoDienThoai', 'MatKhau'], ['TenDangNhap', 'HoTen', 'Email', 'MatKhau']);
  const TenDangNhap = validateUsername(data.TenDangNhap);
  const HoTen = string(data.HoTen, 'HoTen', 120);
  const Email = validateEmail(data.Email);
  const SoDienThoai = own(data, 'SoDienThoai') ? validatePhone(data.SoDienThoai) : null;
  const MatKhau = validatePassword(data.MatKhau, 'MatKhau');

  const MatKhauBam = await hashPassword(MatKhau);

  const created = await db.sequelize.transaction(async transaction => {
    await unique(db.TaiKhoan, { TenDangNhap }, 'MaTaiKhoan', null, 'TenDangNhap', transaction, 'DUPLICATE_USERNAME');
    await unique(db.TaiKhoan, { Email }, 'MaTaiKhoan', null, 'Email', transaction, 'DUPLICATE_EMAIL');
    const role = await resolveCustomerRole(transaction);
    const account = await db.TaiKhoan.create({
      MaVaiTro: role.MaVaiTro,
      TenDangNhap,
      HoTen,
      Email,
      SoDienThoai,
      MatKhauBam,
      TrangThai: 'HOAT_DONG',
    }, { transaction });
    return db.TaiKhoan.findByPk(account.MaTaiKhoan, {
      include: [{ model: db.VaiTro, as: 'VaiTro' }],
      transaction,
    });
  });

  const user = formatUser(created);
  return { token: signToken(user), user };
}

async function login(body) {
  const data = fields(body, ['TaiKhoan', 'MatKhau'], ['TaiKhoan', 'MatKhau']);
  const identifier = string(data.TaiKhoan, 'TaiKhoan', 150);
  if (typeof data.MatKhau !== 'string' || !data.MatKhau.length || data.MatKhau.length > 128) {
    fail(422, 'INVALID_PASSWORD', 'MatKhau không được để trống', 'MatKhau');
  }

  const account = await db.TaiKhoan.findOne({
    where: {
      [Op.or]: [
        { TenDangNhap: identifier },
        { Email: identifier.toLowerCase() },
      ],
    },
    include: [{ model: db.VaiTro, as: 'VaiTro' }],
  });

  if (!account || !(await verifyPassword(data.MatKhau, account.MatKhauBam))) {
    fail(401, 'INVALID_CREDENTIALS', 'Tên đăng nhập, email hoặc mật khẩu không đúng');
  }
  if (account.TrangThai !== 'HOAT_DONG') {
    fail(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa hoặc ngừng hoạt động');
  }

  const user = formatUser(account);
  return { token: signToken(user), user };
}

async function updateProfile(account, body) {
  const data = fields(body, ['HoTen', 'SoDienThoai']);
  const patch = {};
  if (own(data, 'HoTen')) patch.HoTen = string(data.HoTen, 'HoTen', 120);
  if (own(data, 'SoDienThoai')) patch.SoDienThoai = validatePhone(data.SoDienThoai);

  await account.update(patch);
  const reloaded = await db.TaiKhoan.findByPk(account.MaTaiKhoan, {
    include: [{ model: db.VaiTro, as: 'VaiTro' }],
  });
  return formatUser(reloaded);
}

async function changePassword(account, body) {
  const data = fields(body, ['MatKhauCu', 'MatKhauMoi'], ['MatKhauCu', 'MatKhauMoi']);
  if (typeof data.MatKhauCu !== 'string' || !data.MatKhauCu.length) {
    fail(422, 'INVALID_PASSWORD', 'MatKhauCu không được để trống', 'MatKhauCu');
  }
  const MatKhauMoi = validatePassword(data.MatKhauMoi, 'MatKhauMoi');
  if (!(await verifyPassword(data.MatKhauCu, account.MatKhauBam))) {
    fail(401, 'INVALID_CURRENT_PASSWORD', 'Mật khẩu hiện tại không đúng', 'MatKhauCu');
  }
  if (data.MatKhauCu === MatKhauMoi) {
    fail(422, 'SAME_PASSWORD', 'Mật khẩu mới phải khác mật khẩu hiện tại', 'MatKhauMoi');
  }
  const MatKhauBam = await hashPassword(MatKhauMoi);
  await account.update({ MatKhauBam });
  return { updated: true };
}

export default {
  register,
  login,
  me: formatUser,
  updateProfile,
  changePassword,
  authenticateRequest,
  requireRoles,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
};
