const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { app } = require('../server');
const authService = require('../src/services/authService').default;

test('order HTTP flow: place order deducts stock, clears cart, idempotency works, cancel restores stock', async t => {
  const account = {
    MaTaiKhoan: 10,
    TenDangNhap: 'khach10',
    HoTen: 'Khách Mười',
    Email: 'khach10@example.com',
    TrangThai: 'HOAT_DONG',
    VaiTro: { MaVaiTro: 3, TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' },
  };
  const token = authService.signToken(account);

  const variant = {
    MaBienThe: 2,
    MaSanPham: 3,
    SKU: 'AOTHU-M',
    GiaBan: '300000',
    SoLuongTon: 10,
    DangBan: true,
    SanPham: { MaSanPham: 3, TenSanPham: 'Áo Thun', TrangThai: 'DANG_BAN' },
    MauSac: { TenMau: 'Đen' },
    KichCo: { TenKichCo: 'M' },
  };
  const cart = { MaGioHang: 5, MaTaiKhoan: 10, TrangThai: 'DANG_HOAT_DONG' };
  const cartItems = [{ MaGioHang: 5, MaBienThe: 2, SoLuong: 2 }];
  const orders = [];
  const orderItems = [];
  const histories = [];
  const cancelReqs = [];
  const stockLogs = [];

  t.mock.method(db.TaiKhoan, 'findByPk', async pk => (pk === 10 ? account : null));
  t.mock.method(db.sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(db.GioHang, 'findOne', async ({ where }) => (
    cart.MaTaiKhoan === where.MaTaiKhoan && cart.TrangThai === where.TrangThai
      ? { ...cart, async update(p) { Object.assign(cart, p); return this; } }
      : null
  ));
  t.mock.method(db.ChiTietGioHang, 'findAll', async () => [...cartItems]);
  t.mock.method(db.ChiTietGioHang, 'destroy', async () => { cartItems.length = 0; });
  t.mock.method(db.BienTheSanPham, 'findByPk', async pk => (pk === 2 ? variant : null));
  t.mock.method(db.BienTheSanPham, 'update', async patch => {
    variant.SoLuongTon = patch.SoLuongTon;
    return [1];
  });
  t.mock.method(db.DieuChinhSoLuong, 'create', async data => { stockLogs.push(data); return data; });
  t.mock.method(db.DonHang, 'create', async data => {
    const row = { MaDonHang: orders.length + 1, NgayTao: new Date().toISOString(), ...data };
    orders.push(row);
    return row;
  });
  t.mock.method(db.DonHang, 'findOne', async ({ where }) => {
    const found = orders.find(o =>
      (where.MaDonHang === undefined || o.MaDonHang === where.MaDonHang) &&
      (where.MaTaiKhoan === undefined || o.MaTaiKhoan === where.MaTaiKhoan) &&
      (where.KhoaDatHang === undefined || o.KhoaDatHang === where.KhoaDatHang));
    if (!found) return null;
    return {
      ...found,
      ChiTiets: orderItems.filter(i => i.MaDonHang === found.MaDonHang),
      LichSus: histories.filter(h => h.MaDonHang === found.MaDonHang),
      YeuCauHuyDons: cancelReqs.filter(r => r.MaDonHang === found.MaDonHang),
      async update(p) { Object.assign(found, p); Object.assign(this, p); return this; },
    };
  });
  t.mock.method(db.ChiTietDonHang, 'create', async data => {
    const row = { MaCTDonHang: orderItems.length + 1, ...data };
    orderItems.push(row);
    return row;
  });
  t.mock.method(db.ChiTietDonHang, 'findAll', async ({ where }) => orderItems.filter(i => i.MaDonHang === where.MaDonHang));
  t.mock.method(db.LichSuDonHang, 'create', async data => { histories.push(data); return data; });
  t.mock.method(db.YeuCauHuyDon, 'create', async data => { cancelReqs.push(data); return data; });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (url, method = 'GET', body, withAuth = true) => {
    const headers = {};
    if (withAuth) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };

  // Unauthenticated rejected
  assert.equal((await call('/api/orders', 'POST', {}, false)).status, 401);

  // Place order (2 x 300,000 = 600,000 >= 500,000 => free shipping)
  const placed = await call('/api/orders', 'POST', {
    TenNguoiNhan: 'Nguyễn Văn A',
    SoDienThoaiNhan: '0901234567',
    DiaChiGiaoHang: '123 Lê Lợi, Q1, TP.HCM',
    PhuongThuc: 'COD',
    KhoaDatHang: 'idem-order-1',
  });
  assert.equal(placed.status, 201);
  assert.equal(placed.body.data.TongTienHang, '600000');
  assert.equal(placed.body.data.PhiVanChuyen, '0');
  assert.equal(placed.body.data.TongThanhToan, '600000');
  assert.equal(placed.body.data.TrangThai, 'CHO_XAC_NHAN');
  assert.equal(variant.SoLuongTon, 8);
  assert.equal(cart.TrangThai, 'DA_DAT_HANG');
  assert.equal(cartItems.length, 0);

  // Idempotent retry with same KhoaDatHang returns same order without double deduction
  const retry = await call('/api/orders', 'POST', {
    TenNguoiNhan: 'Nguyễn Văn A',
    SoDienThoaiNhan: '0901234567',
    DiaChiGiaoHang: '123 Lê Lợi, Q1, TP.HCM',
    KhoaDatHang: 'idem-order-1',
  });
  assert.equal(retry.status, 201);
  assert.equal(retry.body.data.MaDonHang, placed.body.data.MaDonHang);
  assert.equal(variant.SoLuongTon, 8);

  // Cancel CHO_XAC_NHAN order immediately cancels and restores stock to 10
  const cancelled = await call(`/api/orders/${placed.body.data.MaDonHang}/cancel`, 'POST', { LyDo: 'Đổi ý mua màu khác' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.TrangThai, 'DA_HUY');
  assert.equal(variant.SoLuongTon, 10);
  assert.equal(stockLogs.length, 2);

  const previousBankEnv = {
    BANK_TRANSFER_BANK_ID: process.env.BANK_TRANSFER_BANK_ID,
    BANK_TRANSFER_BANK_NAME: process.env.BANK_TRANSFER_BANK_NAME,
    BANK_TRANSFER_ACCOUNT_NUMBER: process.env.BANK_TRANSFER_ACCOUNT_NUMBER,
    BANK_TRANSFER_ACCOUNT_NAME: process.env.BANK_TRANSFER_ACCOUNT_NAME,
  };
  Object.assign(process.env, {
    BANK_TRANSFER_BANK_ID: 'VCB',
    BANK_TRANSFER_BANK_NAME: 'Vietcombank',
    BANK_TRANSFER_ACCOUNT_NUMBER: '0123456789',
    BANK_TRANSFER_ACCOUNT_NAME: 'CLOTHES STORE',
  });
  t.after(() => {
    for (const [key, value] of Object.entries(previousBankEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  cart.TrangThai = 'DANG_HOAT_DONG';
  cartItems.push({ MaGioHang: 5, MaBienThe: 2, SoLuong: 1 });
  const transferOrder = await call('/api/orders', 'POST', {
    TenNguoiNhan: 'Nguyễn Văn A',
    SoDienThoaiNhan: '0901234567',
    DiaChiGiaoHang: '123 Lê Lợi, Q1, TP.HCM',
    PhuongThuc: 'CHUYEN_KHOAN',
    KhoaDatHang: 'bank-transfer-order-1',
  });
  assert.equal(transferOrder.status, 201);
  assert.equal(transferOrder.body.data.PhuongThuc, 'CHUYEN_KHOAN');
  assert.equal(transferOrder.body.data.TrangThai, 'CHO_THANH_TOAN');
  assert.equal(variant.SoLuongTon, 9);
});
