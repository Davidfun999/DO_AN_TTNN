const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { app } = require('../server');
const authService = require('../src/services/authService').default;

test('RBAC: only ADMIN manages staff accounts; ADMIN and NHAN_VIEN approve orders', async t => {
  const adminUser = { MaTaiKhoan: 1, TenDangNhap: 'admin', HoTen: 'Admin', Email: 'admin@local', TrangThai: 'HOAT_DONG', VaiTro: { MaVaiTro: 1, TenMa: 'ADMIN', TenVaiTro: 'Quản trị viên' } };
  const staffUser = { MaTaiKhoan: 2, TenDangNhap: 'nv1', HoTen: 'Nhân viên 1', Email: 'nv1@local', TrangThai: 'HOAT_DONG', VaiTro: { MaVaiTro: 2, TenMa: 'NHAN_VIEN', TenVaiTro: 'Nhân viên' } };
  const customerUser = { MaTaiKhoan: 3, TenDangNhap: 'kh1', HoTen: 'Khách 1', Email: 'kh1@local', TrangThai: 'HOAT_DONG', VaiTro: { MaVaiTro: 3, TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' } };
  const users = [adminUser, staffUser, customerUser];

  const adminToken = authService.signToken(adminUser);
  const staffToken = authService.signToken(staffUser);
  const customerToken = authService.signToken(customerUser);

  const order = {
    MaDonHang: 50,
    SoDon: 'DH20261205-TEST01',
    MaTaiKhoan: 3,
    TrangThai: 'CHO_XAC_NHAN',
    DonViVanChuyen: null,
    MaVanDon: null,
    TongThanhToan: '300000',
  };
  const histories = [];

  t.mock.method(db.sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.VaiTro, 'findOrCreate', async () => [{ MaVaiTro: 2, TenMa: 'NHAN_VIEN', TenVaiTro: 'Nhân viên' }, false]);
  t.mock.method(db.TaiKhoan, 'findByPk', async pk => {
    const found = users.find(u => u.MaTaiKhoan === pk);
    return found ? { ...found, get() { return { ...found }; }, async update(p) { Object.assign(found, p); return this; } } : null;
  });
  t.mock.method(db.TaiKhoan, 'findOne', async ({ where }) => {
    const found = users.find(u =>
      (where.TenDangNhap && u.TenDangNhap === where.TenDangNhap) ||
      (where.Email && u.Email === where.Email) ||
      (where.MaTaiKhoan && u.MaTaiKhoan === where.MaTaiKhoan && (!where.MaVaiTro || u.VaiTro.MaVaiTro === where.MaVaiTro)));
    return found ? { ...found, get() { return { ...found }; }, async update(p) { Object.assign(found, p); Object.assign(this, p); return this; } } : null;
  });
  t.mock.method(db.TaiKhoan, 'create', async data => {
    const row = { MaTaiKhoan: users.length + 1, NgayTao: new Date().toISOString(), ...data, VaiTro: { MaVaiTro: 2, TenMa: 'NHAN_VIEN', TenVaiTro: 'Nhân viên' } };
    users.push(row);
    return row;
  });
  t.mock.method(db.DonHang, 'findByPk', async pk => {
    if (pk !== order.MaDonHang) return null;
    return {
      ...order,
      ChiTiets: [],
      LichSus: histories,
      YeuCauHuyDons: [],
      async update(p) { Object.assign(order, p); Object.assign(this, p); return this; },
    };
  });
  t.mock.method(db.LichSuDonHang, 'create', async data => { histories.push(data); return data; });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (url, method, body, token) => {
    const headers = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };

  // Staff & Customer cannot create staff accounts
  assert.equal((await call('/api/admin/staff', 'POST', { TenDangNhap: 'nv2', HoTen: 'NV2', Email: 'nv2@clothes.local', MatKhau: '123456' }, staffToken)).status, 403);
  assert.equal((await call('/api/admin/staff', 'POST', { TenDangNhap: 'nv2', HoTen: 'NV2', Email: 'nv2@clothes.local', MatKhau: '123456' }, customerToken)).status, 403);

  // Admin creates staff account
  const created = await call('/api/admin/staff', 'POST', { TenDangNhap: 'nv2', HoTen: 'Nhân viên 2', Email: 'nv2@clothes.local', MatKhau: '123456' }, adminToken);
  assert.equal(created.status, 201);
  assert.equal(created.body.data.VaiTro.TenMa, 'NHAN_VIEN');
  assert.equal(created.body.data.MatKhauBam, undefined);

  // Customer cannot approve orders
  assert.equal((await call('/api/admin/orders/50/status', 'PATCH', { TrangThai: 'DA_XAC_NHAN' }, customerToken)).status, 403);

  // Invalid transition rejected
  const invalid = await call('/api/admin/orders/50/status', 'PATCH', { TrangThai: 'HOAN_THANH' }, staffToken);
  assert.equal(invalid.status, 409);
  assert.equal(invalid.body.errorKey, 'INVALID_STATUS_TRANSITION');

  // Staff approves order CHO_XAC_NHAN -> DA_XAC_NHAN -> DANG_GIAO
  const confirmed = await call('/api/admin/orders/50/status', 'PATCH', { TrangThai: 'DA_XAC_NHAN', GhiChu: 'Đã kiểm tra kho' }, staffToken);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.TrangThai, 'DA_XAC_NHAN');

  const shipped = await call('/api/admin/orders/50/status', 'PATCH', { TrangThai: 'DANG_GIAO', DonViVanChuyen: 'GHN', MaVanDon: 'GHN12345' }, staffToken);
  assert.equal(shipped.status, 200);
  assert.equal(shipped.body.data.TrangThai, 'DANG_GIAO');
  assert.equal(shipped.body.data.MaVanDon, 'GHN12345');
  assert.equal(histories.length, 2);
});
