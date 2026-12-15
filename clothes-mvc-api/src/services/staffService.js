import db from '../database/models';
import { formatUser, hashPassword } from './authService';
import { fail, fields, own, paged, queryFields, searchWhere, string, unique } from './serviceSupport';

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,60}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+\-\s().]{8,20}$/;

async function resolveStaffRole(transaction) {
  const [role] = await db.VaiTro.findOrCreate({
    where: { TenMa: 'NHAN_VIEN' },
    defaults: { TenMa: 'NHAN_VIEN', TenVaiTro: 'Nhân viên' },
    transaction,
  });
  return role;
}

async function list(query = {}) {
  queryFields(query, ['q', 'TrangThai', 'page', 'limit']);
  const role = await resolveStaffRole();
  const where = {
    MaVaiTro: role.MaVaiTro,
    ...searchWhere(query.q, ['TenDangNhap', 'HoTen', 'Email', 'SoDienThoai']),
  };
  if (query.TrangThai) {
    if (!['HOAT_DONG', 'BI_KHOA'].includes(query.TrangThai)) {
      fail(400, 'INVALID_QUERY', 'TrangThai phải là HOAT_DONG hoặc BI_KHOA', 'TrangThai');
    }
    where.TrangThai = query.TrangThai;
  }

  const result = await paged(db.TaiKhoan, query, where, [['MaTaiKhoan', 'DESC']], {
    include: [{ model: db.VaiTro, as: 'VaiTro' }],
  });
  return { ...result, data: result.data.map(formatUser) };
}

async function create(body) {
  const data = fields(body, ['TenDangNhap', 'HoTen', 'Email', 'SoDienThoai', 'MatKhau'], ['TenDangNhap', 'HoTen', 'Email', 'MatKhau']);
  const TenDangNhap = string(data.TenDangNhap, 'TenDangNhap', 60);
  if (!USERNAME_PATTERN.test(TenDangNhap)) {
    fail(422, 'INVALID_USERNAME', 'TenDangNhap phải từ 3–60 ký tự, chỉ gồm chữ, số và . _ -', 'TenDangNhap');
  }
  const HoTen = string(data.HoTen, 'HoTen', 120);
  const Email = string(data.Email, 'Email', 150).toLowerCase();
  if (!EMAIL_PATTERN.test(Email)) {
    fail(422, 'INVALID_EMAIL', 'Email không đúng định dạng', 'Email');
  }
  let SoDienThoai = null;
  if (own(data, 'SoDienThoai') && data.SoDienThoai !== null && data.SoDienThoai !== '') {
    SoDienThoai = string(data.SoDienThoai, 'SoDienThoai', 20);
    if (!PHONE_PATTERN.test(SoDienThoai)) {
      fail(422, 'INVALID_PHONE', 'SoDienThoai phải dài 8–20 ký tự hợp lệ', 'SoDienThoai');
    }
  }
  if (typeof data.MatKhau !== 'string' || data.MatKhau.length < 6 || data.MatKhau.length > 128) {
    fail(422, 'INVALID_PASSWORD', 'MatKhau phải từ 6 đến 128 ký tự', 'MatKhau');
  }

  const MatKhauBam = await hashPassword(data.MatKhau);
  const created = await db.sequelize.transaction(async transaction => {
    await unique(db.TaiKhoan, { TenDangNhap }, 'MaTaiKhoan', null, 'TenDangNhap', transaction, 'DUPLICATE_USERNAME');
    await unique(db.TaiKhoan, { Email }, 'MaTaiKhoan', null, 'Email', transaction, 'DUPLICATE_EMAIL');
    const role = await resolveStaffRole(transaction);
    const row = await db.TaiKhoan.create({
      MaVaiTro: role.MaVaiTro,
      TenDangNhap,
      HoTen,
      Email,
      SoDienThoai,
      MatKhauBam,
      TrangThai: 'HOAT_DONG',
    }, { transaction });
    return db.TaiKhoan.findByPk(row.MaTaiKhoan, {
      include: [{ model: db.VaiTro, as: 'VaiTro' }],
      transaction,
    });
  });

  return formatUser(created);
}

async function updateStatus(staffId, body) {
  const data = fields(body, ['TrangThai'], ['TrangThai']);
  const TrangThai = string(data.TrangThai, 'TrangThai', 20);
  if (!['HOAT_DONG', 'BI_KHOA'].includes(TrangThai)) {
    fail(422, 'INVALID_STATUS', 'TrangThai phải là HOAT_DONG hoặc BI_KHOA', 'TrangThai');
  }

  const role = await resolveStaffRole();
  const account = await db.TaiKhoan.findOne({
    where: { MaTaiKhoan: staffId, MaVaiTro: role.MaVaiTro },
    include: [{ model: db.VaiTro, as: 'VaiTro' }],
  });
  if (!account) fail(404, 'STAFF_NOT_FOUND', 'Không tìm thấy tài khoản nhân viên');
  await account.update({ TrangThai });
  return formatUser(account);
}

export default { list, create, updateStatus };
