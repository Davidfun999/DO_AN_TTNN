import { Op } from 'sequelize';
import db from '../database/models';
import { boolean, fail, fields, integer, own, string } from './serviceSupport';

const PHONE_PATTERN = /^[0-9+\-\s().]{8,20}$/;

function validatePhone(value) {
  const cleaned = string(value, 'SoDienThoai', 20);
  if (!PHONE_PATTERN.test(cleaned)) {
    fail(422, 'INVALID_PHONE', 'SoDienThoai phải dài 8–20 ký tự hợp lệ', 'SoDienThoai');
  }
  return cleaned;
}

async function list(userId) {
  return db.DiaChi.findAll({
    where: { MaTaiKhoan: userId },
    order: [['MacDinh', 'DESC'], ['MaDiaChi', 'DESC']],
  });
}

async function create(userId, body) {
  const data = fields(
    body,
    ['TenNguoiNhan', 'SoDienThoai', 'TinhThanh', 'MaTinhGHN', 'QuanHuyen', 'MaQuanHuyenGHN', 'PhuongXa', 'MaPhuongXaGHN', 'DiaChiCuThe', 'MacDinh'],
    ['TenNguoiNhan', 'SoDienThoai', 'TinhThanh', 'QuanHuyen', 'PhuongXa', 'DiaChiCuThe'],
  );

  const payload = {
    MaTaiKhoan: userId,
    TenNguoiNhan: string(data.TenNguoiNhan, 'TenNguoiNhan', 120),
    SoDienThoai: validatePhone(data.SoDienThoai),
    TinhThanh: string(data.TinhThanh, 'TinhThanh', 100),
    MaTinhGHN: own(data, 'MaTinhGHN') && data.MaTinhGHN !== null && data.MaTinhGHN !== ''
      ? integer(data.MaTinhGHN, 'MaTinhGHN', { min: 1 })
      : null,
    QuanHuyen: string(data.QuanHuyen, 'QuanHuyen', 100),
    MaQuanHuyenGHN: own(data, 'MaQuanHuyenGHN') && data.MaQuanHuyenGHN !== null && data.MaQuanHuyenGHN !== ''
      ? integer(data.MaQuanHuyenGHN, 'MaQuanHuyenGHN', { min: 1 })
      : null,
    PhuongXa: string(data.PhuongXa, 'PhuongXa', 100),
    MaPhuongXaGHN: own(data, 'MaPhuongXaGHN') && data.MaPhuongXaGHN !== null && data.MaPhuongXaGHN !== ''
      ? string(String(data.MaPhuongXaGHN), 'MaPhuongXaGHN', 30)
      : null,
    DiaChiCuThe: string(data.DiaChiCuThe, 'DiaChiCuThe', 255),
    MacDinh: own(data, 'MacDinh') ? boolean(data.MacDinh, 'MacDinh') : false,
  };

  return db.sequelize.transaction(async transaction => {
    const existingCount = await db.DiaChi.count({ where: { MaTaiKhoan: userId }, transaction });
    if (existingCount === 0) payload.MacDinh = true;
    if (payload.MacDinh) {
      await db.DiaChi.update({ MacDinh: false }, { where: { MaTaiKhoan: userId }, transaction });
    }
    return db.DiaChi.create(payload, { transaction });
  });
}

async function update(userId, addressId, body) {
  const data = fields(body, ['TenNguoiNhan', 'SoDienThoai', 'TinhThanh', 'MaTinhGHN', 'QuanHuyen', 'MaQuanHuyenGHN', 'PhuongXa', 'MaPhuongXaGHN', 'DiaChiCuThe', 'MacDinh']);
  const patch = {};
  if (own(data, 'TenNguoiNhan')) patch.TenNguoiNhan = string(data.TenNguoiNhan, 'TenNguoiNhan', 120);
  if (own(data, 'SoDienThoai')) patch.SoDienThoai = validatePhone(data.SoDienThoai);
  if (own(data, 'TinhThanh')) patch.TinhThanh = string(data.TinhThanh, 'TinhThanh', 100);
  if (own(data, 'MaTinhGHN')) patch.MaTinhGHN = data.MaTinhGHN === null || data.MaTinhGHN === '' ? null : integer(data.MaTinhGHN, 'MaTinhGHN', { min: 1 });
  if (own(data, 'QuanHuyen')) patch.QuanHuyen = string(data.QuanHuyen, 'QuanHuyen', 100);
  if (own(data, 'MaQuanHuyenGHN')) patch.MaQuanHuyenGHN = data.MaQuanHuyenGHN === null || data.MaQuanHuyenGHN === '' ? null : integer(data.MaQuanHuyenGHN, 'MaQuanHuyenGHN', { min: 1 });
  if (own(data, 'PhuongXa')) patch.PhuongXa = string(data.PhuongXa, 'PhuongXa', 100);
  if (own(data, 'MaPhuongXaGHN')) patch.MaPhuongXaGHN = data.MaPhuongXaGHN === null || data.MaPhuongXaGHN === '' ? null : string(String(data.MaPhuongXaGHN), 'MaPhuongXaGHN', 30);
  if (own(data, 'DiaChiCuThe')) patch.DiaChiCuThe = string(data.DiaChiCuThe, 'DiaChiCuThe', 255);
  if (own(data, 'MacDinh')) patch.MacDinh = boolean(data.MacDinh, 'MacDinh');

  return db.sequelize.transaction(async transaction => {
    const row = await db.DiaChi.findOne({ where: { MaDiaChi: addressId, MaTaiKhoan: userId }, transaction });
    if (!row) fail(404, 'ADDRESS_NOT_FOUND', 'Không tìm thấy địa chỉ');
    if (patch.MacDinh) {
      await db.DiaChi.update(
        { MacDinh: false },
        { where: { MaTaiKhoan: userId, MaDiaChi: { [Op.ne]: addressId } }, transaction },
      );
    }
    await row.update(patch, { transaction });
    return row;
  });
}

async function remove(userId, addressId) {
  return db.sequelize.transaction(async transaction => {
    const row = await db.DiaChi.findOne({ where: { MaDiaChi: addressId, MaTaiKhoan: userId }, transaction });
    if (!row) fail(404, 'ADDRESS_NOT_FOUND', 'Không tìm thấy địa chỉ');
    const wasDefault = row.MacDinh;
    await row.destroy({ transaction });
    if (wasDefault) {
      const next = await db.DiaChi.findOne({
        where: { MaTaiKhoan: userId },
        order: [['MaDiaChi', 'DESC']],
        transaction,
      });
      if (next) await next.update({ MacDinh: true }, { transaction });
    }
    return null;
  });
}

export default { list, create, update, remove };
