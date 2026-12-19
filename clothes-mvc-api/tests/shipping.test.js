const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/database/models');
const { app } = require('../server');
const authService = require('../src/services/authService').default;
const shippingService = require('../src/services/shipping.service').default;

async function withServer(run) {
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await run(base); } finally { await new Promise(resolve => server.close(resolve)); }
}

function patchMethods(patches) {
  const originals = patches.map(([target, key, fn]) => {
    const original = target[key];
    target[key] = fn;
    return [target, key, original];
  });
  return () => originals.forEach(([target, key, original]) => { target[key] = original; });
}

function saveEnv(keys) {
  const prev = {};
  for (const key of keys) prev[key] = process.env[key];
  return () => {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  };
}

test('shipping config exposes GHN status without leaking secrets', async () => {
  const restoreEnv = saveEnv(['GHN_ENV', 'GHN_TOKEN', 'GHN_SHOP_ID', 'GHN_WEBHOOK_TOKEN', 'GHN_FROM_DISTRICT_ID', 'GHN_FROM_WARD_CODE']);
  process.env.GHN_ENV = 'sandbox';
  process.env.GHN_TOKEN = 'secret-ghn-token-123';
  process.env.GHN_SHOP_ID = '192345';
  process.env.GHN_WEBHOOK_TOKEN = 'secret-webhook-token';
  process.env.GHN_FROM_DISTRICT_ID = '1444';
  process.env.GHN_FROM_WARD_CODE = '20308';

  try {
    await withServer(async base => {
      const res = await fetch(`${base}/api/shipping/config`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.errCode, 0);
      assert.equal(body.data.configured, true);
      assert.equal(body.data.env, 'sandbox');
      assert.equal(body.data.baseUrl, 'https://dev-online-gateway.ghn.vn');
      assert.equal(body.data.shopId, 192345);
      const raw = JSON.stringify(body);
      assert.equal(raw.includes('secret-ghn-token-123'), false);
      assert.equal(raw.includes('secret-webhook-token'), false);
    });
  } finally {
    restoreEnv();
  }
});

test('shipping fee uses live GHN API when configured, free-ships >= 500k, and falls back when unconfigured', async () => {
  const restoreEnv = saveEnv(['GHN_ENV', 'GHN_TOKEN', 'GHN_SHOP_ID', 'GHN_FROM_DISTRICT_ID', 'GHN_FROM_WARD_CODE']);
  const origFetch = globalThis.fetch;

  try {
    delete process.env.GHN_TOKEN;
    delete process.env.GHN_SHOP_ID;

    const fallback = await shippingService.calculateShippingFee({ subtotal: '200000' });
    assert.equal(fallback.provider, 'STANDARD');
    assert.equal(fallback.fee, '30000');

    const fallbackFree = await shippingService.calculateShippingFee({ subtotal: '500000' });
    assert.equal(fallbackFree.freeShipping, true);
    assert.equal(fallbackFree.fee, '0');

    process.env.GHN_ENV = 'sandbox';
    process.env.GHN_TOKEN = 'test-token';
    process.env.GHN_SHOP_ID = '123456';
    process.env.GHN_FROM_DISTRICT_ID = '1444';
    process.env.GHN_FROM_WARD_CODE = '20308';

    let seenUrl = '';
    let seenHeaders = {};
    const mockFetch = async (url, init) => {
      seenUrl = url;
      seenHeaders = init.headers;
      return {
        ok: true,
        status: 200,
        json: async () => ({ code: 200, message: 'Success', data: { total: 36500, service_fee: 36500, insurance_fee: 0 } }),
      };
    };

    const live = await shippingService.calculateShippingFee(
      { toDistrictId: 1450, toWardCode: '20804', weight: 600, subtotal: '250000' },
      mockFetch,
    );
    assert.equal(seenUrl, 'https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/fee');
    assert.equal(seenHeaders.Token, 'test-token');
    assert.equal(seenHeaders.ShopId, '123456');
    assert.equal(live.provider, 'GHN');
    assert.equal(live.fee, '36500');
    assert.equal(live.rawFee, '36500');

    const liveFree = await shippingService.calculateShippingFee(
      { toDistrictId: 1450, toWardCode: '20804', weight: 600, subtotal: '650000' },
      mockFetch,
    );
    assert.equal(liveFree.provider, 'GHN');
    assert.equal(liveFree.freeShipping, true);
    assert.equal(liveFree.fee, '0');
    assert.equal(liveFree.rawFee, '36500');
  } finally {
    globalThis.fetch = origFetch;
    restoreEnv();
  }
});

test('GHN create shipment and webhook sync update order status and restore stock on cancel', async () => {
  const restoreEnv = saveEnv(['GHN_ENV', 'GHN_TOKEN', 'GHN_SHOP_ID', 'GHN_WEBHOOK_TOKEN', 'GHN_FROM_DISTRICT_ID', 'GHN_FROM_WARD_CODE']);
  process.env.GHN_ENV = 'sandbox';
  process.env.GHN_TOKEN = 'test-token';
  process.env.GHN_SHOP_ID = '999888';
  process.env.GHN_WEBHOOK_TOKEN = 'wh-secret-99';
  process.env.GHN_FROM_DISTRICT_ID = '1444';
  process.env.GHN_FROM_WARD_CODE = '20308';

  const orderState = {
    MaDonHang: 77,
    SoDon: 'DH20261219-ABC123',
    MaTaiKhoan: 10,
    TenNguoiNhan: 'Nguyễn Văn A',
    SoDienThoaiNhan: '0901234567',
    DiaChiGiaoHang: '123 Lê Lợi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh',
    MaQuanHuyenGHN: 1442,
    MaPhuongXaGHN: '20101',
    PhuongThuc: 'COD',
    TrangThai: 'DA_XAC_NHAN',
    TongTienHang: '250000',
    PhiVanChuyen: '32000',
    TongThanhToan: '282000',
    GhiChu: 'Giao giờ hành chính',
    DonViVanChuyen: null,
    MaVanDon: null,
    TrangThaiGHN: null,
    ThoiGianGiaoDuKien: null,
    ChiTiets: [
      { MaCTDonHang: 1, MaBienThe: 501, TenSanPhamChupLai: 'Áo sơ mi', MauChupLai: 'Trắng', KichCoChupLai: 'L', SoLuong: 2, DonGia: '125000' },
    ],
    LichSus: [],
    YeuCauHuyDons: [],
    async update(patch) { Object.assign(this, patch); return this; },
  };
  const historyRows = [];
  const stockAdjustments = [];
  const variantRow = { MaBienThe: 501, SoLuongTon: 8 };
  const adminAccount = {
    MaTaiKhoan: 1,
    TenDangNhap: 'admin',
    TrangThai: 'HOAT_DONG',
    VaiTro: { TenMa: 'ADMIN', TenVaiTro: 'Quản trị viên' },
  };
  const customerAccount = {
    MaTaiKhoan: 10,
    TenDangNhap: 'khach',
    TrangThai: 'HOAT_DONG',
    VaiTro: { TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' },
  };
  const adminToken = authService.signToken(adminAccount);
  const customerToken = authService.signToken(customerAccount);

  const restoreDb = patchMethods([
    [db.sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } })],
    [db.TaiKhoan, 'findByPk', async id => (id === 1 ? adminAccount : id === 10 ? customerAccount : null)],
    [db.DonHang, 'findByPk', async id => (Number(id) === 77 ? orderState : null)],
    [db.DonHang, 'findOne', async ({ where }) => {
      if (where.MaVanDon && where.MaVanDon === orderState.MaVanDon) return orderState;
      if (where.SoDon && where.SoDon === orderState.SoDon) return orderState;
      return null;
    }],
    [db.ChiTietDonHang, 'findAll', async () => orderState.ChiTiets],
    [db.BienTheSanPham, 'findByPk', async id => (id === 501 ? variantRow : null)],
    [db.BienTheSanPham, 'update', async patch => { variantRow.SoLuongTon = patch.SoLuongTon; return [1]; }],
    [db.DieuChinhSoLuong, 'create', async row => { stockAdjustments.push(row); return row; }],
    [db.LichSuDonHang, 'create', async row => { historyRows.push(row); orderState.LichSus.push(row); return row; }],
  ]);

  try {
    // 1. Customer cannot call admin GHN create endpoint
    await withServer(async base => {
      const forbidden = await fetch(`${base}/api/admin/orders/77/ghn/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({}),
      });
      assert.equal(forbidden.status, 403);
    });

    // 2. Admin creates GHN shipment
    const mockCreateFetch = async (url, init) => {
      assert.equal(url, 'https://dev-online-gateway.ghn.vn/shiip/public-api/v2/shipping-order/create');
      const sent = JSON.parse(init.body);
      assert.equal(sent.client_order_code, 'DH20261219-ABC123');
      assert.equal(sent.cod_amount, 282000);
      assert.equal(sent.to_ward_name, 'Phường Bến Thành');
      assert.equal(sent.to_district_name, 'Quận 1');
      assert.equal(sent.to_province_name, 'TP. Hồ Chí Minh');
      assert.equal(sent.items.length, 1);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: 200,
          message: 'Success',
          data: {
            order_code: 'GHN-L89XYZ',
            total_fee: 32000,
            expected_delivery_time: '2026-12-22T17:00:00Z',
          },
        }),
      };
    };

    const created = await shippingService.createGhnShipment(1, 77, { weight: 600 }, mockCreateFetch);
    assert.equal(created.shipment.orderCode, 'GHN-L89XYZ');
    assert.equal(orderState.DonViVanChuyen, 'GHN');
    assert.equal(orderState.MaVanDon, 'GHN-L89XYZ');
    assert.equal(orderState.TrangThai, 'DANG_GIAO');
    assert.equal(orderState.TrangThaiGHN, 'ready_to_pick');

    // 3. Webhook rejects wrong token and accepts valid token
    await withServer(async base => {
      const badToken = await fetch(`${base}/api/shipping/ghn/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghn-token': 'wrong' },
        body: JSON.stringify({ OrderCode: 'GHN-L89XYZ', Status: 'delivered' }),
      });
      assert.equal(badToken.status, 401);

      const delivered = await fetch(`${base}/api/shipping/ghn/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghn-token': 'wh-secret-99' },
        body: JSON.stringify({ OrderCode: 'GHN-L89XYZ', ClientOrderCode: 'DH20261219-ABC123', Status: 'delivered', Description: 'Giao thành công' }),
      });
      assert.equal(delivered.status, 200);
      assert.equal(orderState.TrangThai, 'DA_GIAO');
      assert.equal(orderState.TrangThaiGHN, 'delivered');

      // Simulate return/cancel restoring stock
      orderState.TrangThai = 'DANG_GIAO';
      const returned = await fetch(`${base}/api/shipping/ghn/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghn-token': 'wh-secret-99' },
        body: JSON.stringify({ OrderCode: 'GHN-L89XYZ', Status: 'returned', Reason: 'Khách không nhận' }),
      });
      assert.equal(returned.status, 200);
      assert.equal(orderState.TrangThai, 'DA_HUY');
      assert.equal(variantRow.SoLuongTon, 10);
      assert.equal(stockAdjustments.length, 1);
      assert.ok(adminToken.length > 10);
    });
  } finally {
    restoreDb();
    restoreEnv();
  }
});
