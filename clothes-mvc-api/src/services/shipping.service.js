import crypto from 'node:crypto';
import db from '../database/models';
import { fail, fields, integer, own, string } from './serviceSupport';

export const FREE_SHIPPING_THRESHOLD = 500000n;
export const STANDARD_SHIPPING_FEE = 30000n;
const DEFAULT_WEIGHT_GRAM = 300;
const ALLOWED_REQUIRED_NOTES = ['CHOTHUHANG', 'CHOXEMHANGKHONGTHU', 'KHONGCHOXEMHANG'];
const GHN_BASE_URLS = {
  sandbox: 'https://dev-online-gateway.ghn.vn',
  production: 'https://online-gateway.ghn.vn',
};

const GHN_STATUS_LABELS = {
  ready_to_pick: 'Chờ lấy hàng',
  picking: 'Đang lấy hàng',
  cancel: 'Đã hủy vận đơn',
  money_collect_picking: 'Đang thu tiền người gửi',
  picked: 'Đã lấy hàng',
  storing: 'Hàng đang ở kho GHN',
  transporting: 'Đang luân chuyển',
  sorting: 'Đang phân loại',
  delivering: 'Đang giao hàng',
  money_collect_delivering: 'Đang giao hàng (thu hộ COD)',
  delivered: 'Giao hàng thành công',
  delivery_fail: 'Giao hàng thất bại',
  waiting_to_return: 'Chờ xác nhận giao lại / hoàn',
  return: 'Đang chuyển hoàn',
  return_transporting: 'Đang luân chuyển hoàn',
  return_sorting: 'Đang phân loại hoàn',
  returning: 'Đang hoàn hàng về shop',
  return_fail: 'Hoàn hàng thất bại',
  returned: 'Đã hoàn hàng về shop',
  exception: 'Đơn hàng ngoại lệ',
  damage: 'Hàng hư hỏng',
  lost: 'Hàng thất lạc',
};

const MASTER_DATA_TTL_MS = 10 * 60 * 1000;
const masterCache = new Map();

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const actual = Buffer.from(a);
  const expected = Buffer.from(b);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function getGhnConfig() {
  const envRaw = (process.env.GHN_ENV || 'sandbox').trim().toLowerCase();
  const env = envRaw === 'production' ? 'production' : 'sandbox';
  const baseUrl = (process.env.GHN_BASE_URL || GHN_BASE_URLS[env]).replace(/\/+$/, '');
  const token = (process.env.GHN_TOKEN || '').trim();
  const shopIdRaw = (process.env.GHN_SHOP_ID || '').trim();
  const shopId = /^\d+$/.test(shopIdRaw) ? Number(shopIdRaw) : null;
  const fromDistrictRaw = (process.env.GHN_FROM_DISTRICT_ID || '').trim();
  const fromDistrictId = /^\d+$/.test(fromDistrictRaw) ? Number(fromDistrictRaw) : null;
  const fromWardCode = (process.env.GHN_FROM_WARD_CODE || '').trim();
  const weightRaw = (process.env.GHN_DEFAULT_WEIGHT_GRAM || '').trim();
  const defaultWeightGram = /^\d+$/.test(weightRaw) && Number(weightRaw) >= 50 ? Number(weightRaw) : DEFAULT_WEIGHT_GRAM;

  return {
    configured: Boolean(token && shopId),
    env,
    baseUrl,
    shopId,
    fromName: (process.env.GHN_FROM_NAME || 'CLOTHES Store').trim(),
    fromPhone: (process.env.GHN_FROM_PHONE || '').trim(),
    fromAddress: (process.env.GHN_FROM_ADDRESS || '').trim(),
    fromWardName: (process.env.GHN_FROM_WARD_NAME || '').trim(),
    fromDistrictName: (process.env.GHN_FROM_DISTRICT_NAME || '').trim(),
    fromProvinceName: (process.env.GHN_FROM_PROVINCE_NAME || '').trim(),
    fromDistrictId,
    fromWardCode,
    defaultWeightGram,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD.toString(),
    standardShippingFee: STANDARD_SHIPPING_FEE.toString(),
  };
}

function getGhnSecrets() {
  return {
    token: (process.env.GHN_TOKEN || '').trim(),
    webhookToken: (process.env.GHN_WEBHOOK_TOKEN || '').trim(),
  };
}

export function clearMasterDataCache() {
  masterCache.clear();
}

export async function ghnRequest(path, { method = 'POST', body, withShopId = true, fetchImpl = globalThis.fetch } = {}) {
  const config = getGhnConfig();
  const { token } = getGhnSecrets();
  if (!token) fail(503, 'GHN_NOT_CONFIGURED', 'Cửa hàng chưa cấu hình GHN_TOKEN');
  if (withShopId && !config.shopId) fail(503, 'GHN_NOT_CONFIGURED', 'Cửa hàng chưa cấu hình GHN_SHOP_ID');
  if (typeof fetchImpl !== 'function') fail(500, 'FETCH_UNAVAILABLE', 'Môi trường không hỗ trợ HTTP client');

  const headers = {
    Token: token,
    'Content-Type': 'application/json',
  };
  if (withShopId && config.shopId) headers.ShopId = String(config.shopId);

  let response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    fail(502, 'GHN_UNREACHABLE', 'Không thể kết nối tới cổng API Giao Hàng Nhanh (GHN)');
  }

  let json;
  try {
    json = await response.json();
  } catch {
    fail(502, 'GHN_INVALID_RESPONSE', 'Cổng GHN trả về dữ liệu không hợp lệ');
  }

  if (!response.ok || (json && json.code !== undefined && json.code !== 200)) {
    const message = json?.message || json?.code_message_value || `GHN API lỗi (${response.status})`;
    fail(response.status >= 400 && response.status < 500 ? 422 : 502, 'GHN_API_ERROR', message);
  }
  return json?.data ?? json;
}

async function cachedMasterData(key, loader) {
  const hit = masterCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;
  const data = await loader();
  masterCache.set(key, { data, expiresAt: Date.now() + MASTER_DATA_TTL_MS });
  return data;
}

export async function getProvinces(fetchImpl) {
  return cachedMasterData('provinces', async () => {
    const rows = await ghnRequest('/shiip/public-api/master-data/province', {
      method: 'GET',
      withShopId: false,
      fetchImpl,
    });
    return (Array.isArray(rows) ? rows : [])
      .map(item => ({
        ProvinceID: item.ProvinceID,
        ProvinceName: item.ProvinceName,
        Code: item.Code || '',
      }))
      .sort((a, b) => a.ProvinceName.localeCompare(b.ProvinceName, 'vi'));
  });
}

export async function getDistricts(provinceId, fetchImpl) {
  const pid = integer(provinceId, 'provinceId', { min: 1, status: 400 });
  return cachedMasterData(`districts:${pid}`, async () => {
    const rows = await ghnRequest('/shiip/public-api/master-data/district', {
      method: 'POST',
      body: { province_id: pid },
      withShopId: false,
      fetchImpl,
    });
    return (Array.isArray(rows) ? rows : [])
      .map(item => ({
        DistrictID: item.DistrictID,
        ProvinceID: item.ProvinceID,
        DistrictName: item.DistrictName,
        Code: item.Code || '',
      }))
      .sort((a, b) => a.DistrictName.localeCompare(b.DistrictName, 'vi'));
  });
}

export async function getWards(districtId, fetchImpl) {
  const did = integer(districtId, 'districtId', { min: 1, status: 400 });
  return cachedMasterData(`wards:${did}`, async () => {
    const rows = await ghnRequest('/shiip/public-api/master-data/ward', {
      method: 'POST',
      body: { district_id: did },
      withShopId: false,
      fetchImpl,
    });
    return (Array.isArray(rows) ? rows : [])
      .map(item => ({
        WardCode: String(item.WardCode),
        DistrictID: item.DistrictID,
        WardName: item.WardName,
      }))
      .sort((a, b) => a.WardName.localeCompare(b.WardName, 'vi'));
  });
}

export async function getAvailableServices(query, fetchImpl) {
  const config = getGhnConfig();
  const toDistrictId = integer(query.toDistrictId, 'toDistrictId', { min: 1, status: 400 });
  const fromDistrictId = query.fromDistrictId
    ? integer(query.fromDistrictId, 'fromDistrictId', { min: 1, status: 400 })
    : config.fromDistrictId;
  if (!fromDistrictId) fail(422, 'GHN_FROM_DISTRICT_REQUIRED', 'Chưa cấu hình GHN_FROM_DISTRICT_ID của kho gửi');

  const rows = await ghnRequest('/shiip/public-api/v2/shipping-order/available-services', {
    method: 'POST',
    body: {
      shop_id: config.shopId,
      from_district: fromDistrictId,
      to_district: toDistrictId,
    },
    withShopId: true,
    fetchImpl,
  });
  return Array.isArray(rows) ? rows : [];
}

export async function calculateShippingFee(body, fetchImpl) {
  const data = fields(
    body || {},
    ['toDistrictId', 'toWardCode', 'weight', 'subtotal', 'serviceTypeId', 'insuranceValue', 'length', 'width', 'height'],
    [],
    { nonempty: false },
  );
  const config = getGhnConfig();
  const subtotal = own(data, 'subtotal') && data.subtotal !== null && data.subtotal !== ''
    ? BigInt(String(data.subtotal).replace(/[^\d]/g, '') || '0')
    : 0n;
  const freeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;

  const toDistrictId = own(data, 'toDistrictId') && data.toDistrictId !== null && data.toDistrictId !== ''
    ? integer(data.toDistrictId, 'toDistrictId', { min: 1 })
    : null;
  const toWardCode = own(data, 'toWardCode') && data.toWardCode !== null && data.toWardCode !== ''
    ? string(String(data.toWardCode), 'toWardCode', 30)
    : '';
  const weight = own(data, 'weight') && data.weight !== null && data.weight !== ''
    ? integer(data.weight, 'weight', { min: 50, max: 50000 })
    : config.defaultWeightGram;
  const serviceTypeId = own(data, 'serviceTypeId') && data.serviceTypeId !== null && data.serviceTypeId !== ''
    ? integer(data.serviceTypeId, 'serviceTypeId', { min: 1, max: 10 })
    : 2;

  if (!config.configured || !toDistrictId || !toWardCode) {
    const rawFee = STANDARD_SHIPPING_FEE;
    const fee = freeShipping ? 0n : rawFee;
    return {
      provider: 'STANDARD',
      configured: config.configured,
      freeShipping,
      fee: fee.toString(),
      rawFee: rawFee.toString(),
      serviceFee: rawFee.toString(),
      insuranceFee: '0',
      serviceTypeId,
      expectedDeliveryTime: null,
    };
  }

  const insuranceValue = own(data, 'insuranceValue') && data.insuranceValue !== null && data.insuranceValue !== ''
    ? integer(data.insuranceValue, 'insuranceValue', { min: 0, max: 5000000 })
    : Number(subtotal > 5000000n ? 5000000n : subtotal);

  const feePayload = {
    service_type_id: serviceTypeId,
    to_district_id: toDistrictId,
    to_ward_code: toWardCode,
    weight,
    length: own(data, 'length') && data.length ? integer(data.length, 'length', { min: 1, max: 200 }) : 25,
    width: own(data, 'width') && data.width ? integer(data.width, 'width', { min: 1, max: 200 }) : 20,
    height: own(data, 'height') && data.height ? integer(data.height, 'height', { min: 1, max: 200 }) : 10,
    insurance_value: insuranceValue,
  };
  if (config.fromDistrictId) feePayload.from_district_id = config.fromDistrictId;
  if (config.fromWardCode) feePayload.from_ward_code = config.fromWardCode;

  const feeData = await ghnRequest('/shiip/public-api/v2/shipping-order/fee', {
    method: 'POST',
    body: feePayload,
    withShopId: true,
    fetchImpl,
  });

  const rawFee = BigInt(Math.max(0, Math.round(Number(feeData?.total || 0))));
  const fee = freeShipping ? 0n : rawFee;

  return {
    provider: 'GHN',
    configured: true,
    freeShipping,
    fee: fee.toString(),
    rawFee: rawFee.toString(),
    serviceFee: String(Math.round(Number(feeData?.service_fee || 0))),
    insuranceFee: String(Math.round(Number(feeData?.insurance_fee || 0))),
    serviceTypeId,
    expectedDeliveryTime: null,
  };
}

export function mapGhnStatusToOrderStatus(ghnStatus) {
  const normalized = String(ghnStatus || '').trim().toLowerCase();
  if (['delivered'].includes(normalized)) return 'DA_GIAO';
  if (['cancel', 'returned'].includes(normalized)) return 'DA_HUY';
  if ([
    'ready_to_pick', 'picking', 'money_collect_picking', 'picked',
    'storing', 'transporting', 'sorting', 'delivering',
    'money_collect_delivering', 'delivery_fail', 'waiting_to_return',
    'return', 'return_transporting', 'return_sorting', 'returning', 'return_fail',
  ].includes(normalized)) {
    return 'DANG_GIAO';
  }
  return null;
}

export function ghnStatusLabel(status) {
  return GHN_STATUS_LABELS[String(status || '').trim().toLowerCase()] || status || '';
}

async function loadAdminOrder(orderId, transaction) {
  return db.DonHang.findByPk(orderId, {
    include: [
      { model: db.TaiKhoan, as: 'TaiKhoan', attributes: ['MaTaiKhoan', 'TenDangNhap', 'HoTen', 'Email', 'SoDienThoai'] },
      {
        model: db.ChiTietDonHang,
        as: 'ChiTiets',
        include: [{
          model: db.BienTheSanPham,
          as: 'BienThe',
          include: [{ model: db.AnhSanPham, as: 'AnhSanPham' }],
        }],
      },
      { model: db.LichSuDonHang, as: 'LichSus' },
      { model: db.YeuCauHuyDon, as: 'YeuCauHuyDons' },
    ],
    order: [
      [{ model: db.ChiTietDonHang, as: 'ChiTiets' }, 'MaCTDonHang', 'ASC'],
      [{ model: db.LichSuDonHang, as: 'LichSus' }, 'MaLichSu', 'ASC'],
      [{ model: db.YeuCauHuyDon, as: 'YeuCauHuyDons' }, 'MaYeuCauHuy', 'DESC'],
    ],
    transaction,
  });
}

async function restoreOrderStock(order, actorId, reason, transaction) {
  const items = await db.ChiTietDonHang.findAll({
    where: { MaDonHang: order.MaDonHang },
    order: [['MaBienThe', 'ASC']],
    transaction,
  });
  for (const item of items) {
    const variant = await db.BienTheSanPham.findByPk(item.MaBienThe, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (variant) {
      const restored = variant.SoLuongTon + item.SoLuong;
      await db.BienTheSanPham.update(
        { SoLuongTon: restored, PhienBan: db.sequelize.literal('PhienBan + 1') },
        { where: { MaBienThe: variant.MaBienThe }, transaction },
      );
      await db.DieuChinhSoLuong.create({
        MaBienThe: variant.MaBienThe,
        SoLuongTruoc: variant.SoLuongTon,
        SoLuongSau: restored,
        LyDo: reason,
        MaNguoiThucHien: actorId,
      }, { transaction });
    }
  }
}

function normalizeGhnPhone(phone) {
  const cleaned = String(phone || '').replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+84')) return `0${cleaned.slice(3)}`;
  if (cleaned.startsWith('84') && cleaned.length >= 10) return `0${cleaned.slice(2)}`;
  return cleaned;
}

function parseAddressParts(fullAddress) {
  const parts = String(fullAddress || '').split(',').map(p => p.trim()).filter(Boolean);
  if (parts.length >= 4) {
    return {
      provinceName: parts[parts.length - 1],
      districtName: parts[parts.length - 2],
      wardName: parts[parts.length - 3],
    };
  }
  return null;
}

export async function createGhnShipment(actorId, orderId, body = {}, fetchImpl) {
  const data = fields(
    body || {},
    ['toDistrictId', 'toWardCode', 'weight', 'length', 'width', 'height', 'serviceTypeId', 'paymentTypeId', 'requiredNote', 'note'],
    [],
    { nonempty: false },
  );
  const config = getGhnConfig();
  if (!config.configured) {
    fail(503, 'GHN_NOT_CONFIGURED', 'Chưa cấu hình GHN_TOKEN và GHN_SHOP_ID trong file .env');
  }

  const order = await db.DonHang.findByPk(orderId, {
    include: [{ model: db.ChiTietDonHang, as: 'ChiTiets' }],
  });
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (!['DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(order.TrangThai)) {
    fail(409, 'INVALID_ORDER_STATUS', 'Chỉ tạo vận đơn GHN cho đơn đã xác nhận hoặc đang chuẩn bị');
  }
  if (order.MaVanDon) {
    fail(409, 'SHIPMENT_ALREADY_EXISTS', `Đơn hàng đã có mã vận đơn ${order.MaVanDon}`);
  }

  const toDistrictId = own(data, 'toDistrictId') && data.toDistrictId !== null && data.toDistrictId !== ''
    ? integer(data.toDistrictId, 'toDistrictId', { min: 1 })
    : order.MaQuanHuyenGHN;
  const toWardCode = own(data, 'toWardCode') && data.toWardCode !== null && data.toWardCode !== ''
    ? string(String(data.toWardCode), 'toWardCode', 30)
    : (order.MaPhuongXaGHN || '');

  if (!toDistrictId || !toWardCode) {
    fail(422, 'GHN_DESTINATION_REQUIRED', 'Vui lòng chọn Quận/Huyện và Phường/Xã GHN trước khi tạo vận đơn');
  }

  const totalQty = (order.ChiTiets || []).reduce((sum, item) => sum + Number(item.SoLuong || 0), 0) || 1;
  const weight = own(data, 'weight') && data.weight !== null && data.weight !== ''
    ? integer(data.weight, 'weight', { min: 50, max: 50000 })
    : Math.max(200, totalQty * config.defaultWeightGram);
  const length = own(data, 'length') && data.length ? integer(data.length, 'length', { min: 1, max: 200 }) : 25;
  const width = own(data, 'width') && data.width ? integer(data.width, 'width', { min: 1, max: 200 }) : 20;
  const height = own(data, 'height') && data.height ? integer(data.height, 'height', { min: 1, max: 200 }) : 10;
  const serviceTypeId = own(data, 'serviceTypeId') && data.serviceTypeId
    ? integer(data.serviceTypeId, 'serviceTypeId', { min: 1, max: 10 })
    : (order.DichVuGHN || 2);
  const paymentTypeId = own(data, 'paymentTypeId') && data.paymentTypeId
    ? integer(data.paymentTypeId, 'paymentTypeId', { min: 1, max: 2 })
    : 1;
  const requiredNote = own(data, 'requiredNote') && data.requiredNote
    ? string(data.requiredNote, 'requiredNote', 40)
    : 'CHOXEMHANGKHONGTHU';
  if (!ALLOWED_REQUIRED_NOTES.includes(requiredNote)) {
    fail(422, 'INVALID_REQUIRED_NOTE', 'requiredNote không hợp lệ', 'requiredNote');
  }
  const note = own(data, 'note') && data.note !== null && data.note !== ''
    ? string(data.note, 'note', 500)
    : (order.GhiChu || '');

  const codAmount = order.PhuongThuc === 'COD' ? Number(order.TongThanhToan || 0) : 0;
  const insuranceValue = Math.min(5000000, Number(order.TongTienHang || 0));
  const parsedTo = parseAddressParts(order.DiaChiGiaoHang);

  const ghnPayload = {
    payment_type_id: paymentTypeId,
    note,
    required_note: requiredNote,
    client_order_code: order.SoDon,
    to_name: order.TenNguoiNhan,
    to_phone: normalizeGhnPhone(order.SoDienThoaiNhan),
    to_address: order.DiaChiGiaoHang,
    ...(parsedTo
      ? {
        to_ward_name: parsedTo.wardName,
        to_district_name: parsedTo.districtName,
        to_province_name: parsedTo.provinceName,
      }
      : {
        to_ward_code: toWardCode,
        to_district_id: toDistrictId,
      }),
    cod_amount: codAmount,
    content: `Đơn hàng quần áo ${order.SoDon}`,
    weight,
    length,
    width,
    height,
    insurance_value: insuranceValue,
    service_type_id: serviceTypeId,
    items: (order.ChiTiets || []).map(item => ({
      name: `${item.TenSanPhamChupLai}${item.MauChupLai ? ` - ${item.MauChupLai}` : ''}${item.KichCoChupLai ? `/${item.KichCoChupLai}` : ''}`,
      code: String(item.MaBienThe),
      quantity: Number(item.SoLuong || 1),
      price: Number(item.DonGia || 0),
      weight: Math.max(100, Math.round(weight / totalQty)),
    })),
  };
  if (config.fromWardName && config.fromDistrictName && config.fromProvinceName) {
    ghnPayload.from_name = config.fromName || 'CLOTHES Store';
    if (config.fromPhone) ghnPayload.from_phone = normalizeGhnPhone(config.fromPhone);
    if (config.fromAddress) ghnPayload.from_address = config.fromAddress;
    ghnPayload.from_ward_name = config.fromWardName;
    ghnPayload.from_district_name = config.fromDistrictName;
    ghnPayload.from_province_name = config.fromProvinceName;
  } else {
    if (config.fromDistrictId) ghnPayload.from_district_id = config.fromDistrictId;
    if (config.fromWardCode) ghnPayload.from_ward_code = config.fromWardCode;
  }

  const created = await ghnRequest('/shiip/public-api/v2/shipping-order/create', {
    method: 'POST',
    body: ghnPayload,
    withShopId: true,
    fetchImpl,
  });

  const orderCode = created?.order_code;
  if (!orderCode) fail(502, 'GHN_INVALID_RESPONSE', 'GHN không trả về mã vận đơn (order_code)');
  const expectedTime = created?.expected_delivery_time ? new Date(created.expected_delivery_time) : null;

  return db.sequelize.transaction(async transaction => {
    const locked = await db.DonHang.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    const prevStatus = locked.TrangThai;
    await locked.update({
      DonViVanChuyen: 'GHN',
      MaVanDon: orderCode,
      MaQuanHuyenGHN: toDistrictId,
      MaPhuongXaGHN: toWardCode,
      DichVuGHN: serviceTypeId,
      TrangThai: 'DANG_GIAO',
      TrangThaiGHN: 'ready_to_pick',
      ThoiGianGiaoDuKien: expectedTime && !Number.isNaN(expectedTime.getTime()) ? expectedTime : null,
    }, { transaction });

    await db.LichSuDonHang.create({
      MaDonHang: locked.MaDonHang,
      TrangThaiCu: prevStatus,
      TrangThaiMoi: 'DANG_GIAO',
      MaNguoiThucHien: actorId,
      GhiChu: `Tạo vận đơn GHN thành công: ${orderCode}`,
    }, { transaction });

    const updatedOrder = await loadAdminOrder(locked.MaDonHang, transaction);
    return {
      order: updatedOrder,
      shipment: {
        orderCode,
        totalFee: created?.total_fee ?? null,
        expectedDeliveryTime: created?.expected_delivery_time || null,
        status: 'ready_to_pick',
        statusLabel: ghnStatusLabel('ready_to_pick'),
      },
    };
  });
}

async function applyGhnStatusUpdate(orderId, ghnStatus, { actorId = null, reasonNote = '', expectedDeliveryTime = null } = {}) {
  const normalized = String(ghnStatus || '').trim().toLowerCase();
  if (!normalized) return null;

  return db.sequelize.transaction(async transaction => {
    const order = await db.DonHang.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) return null;

    const prevOrderStatus = order.TrangThai;
    const prevGhnStatus = order.TrangThaiGHN;
    const mappedStatus = mapGhnStatusToOrderStatus(normalized);
    const patch = { TrangThaiGHN: normalized };

    if (expectedDeliveryTime) {
      const parsedDate = new Date(expectedDeliveryTime);
      if (!Number.isNaN(parsedDate.getTime())) patch.ThoiGianGiaoDuKien = parsedDate;
    }

    let nextOrderStatus = prevOrderStatus;
    if (mappedStatus && !['HOAN_THANH', 'DA_HUY'].includes(prevOrderStatus)) {
      if (mappedStatus === 'DA_HUY') {
        await restoreOrderStock(order, actorId, `Hoàn tồn do vận đơn GHN ${order.MaVanDon || order.SoDon} trạng thái ${normalized}`, transaction);
        nextOrderStatus = 'DA_HUY';
        patch.TrangThai = 'DA_HUY';
      } else if (mappedStatus === 'DA_GIAO' && prevOrderStatus !== 'DA_GIAO') {
        nextOrderStatus = 'DA_GIAO';
        patch.TrangThai = 'DA_GIAO';
      } else if (mappedStatus === 'DANG_GIAO' && ['DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(prevOrderStatus)) {
        nextOrderStatus = 'DANG_GIAO';
        patch.TrangThai = 'DANG_GIAO';
      }
    }

    await order.update(patch, { transaction });

    if (prevGhnStatus !== normalized || prevOrderStatus !== nextOrderStatus) {
      await db.LichSuDonHang.create({
        MaDonHang: order.MaDonHang,
        TrangThaiCu: prevOrderStatus,
        TrangThaiMoi: nextOrderStatus,
        MaNguoiThucHien: actorId,
        GhiChu: reasonNote || `GHN cập nhật trạng thái: ${ghnStatusLabel(normalized)} (${normalized})`,
      }, { transaction });
    }

    return loadAdminOrder(order.MaDonHang, transaction);
  });
}

export async function syncGhnShipment(actorId, orderId, fetchImpl) {
  const order = await db.DonHang.findByPk(orderId);
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (!order.MaVanDon) fail(422, 'NO_TRACKING_CODE', 'Đơn hàng chưa có mã vận đơn GHN');

  const detail = await ghnRequest('/shiip/public-api/v2/shipping-order/detail', {
    method: 'POST',
    body: { order_code: order.MaVanDon },
    withShopId: true,
    fetchImpl,
  });

  const ghnStatus = detail?.status || order.TrangThaiGHN || '';
  const updatedOrder = await applyGhnStatusUpdate(order.MaDonHang, ghnStatus, {
    actorId,
    expectedDeliveryTime: detail?.leadtime || null,
  });

  return {
    order: updatedOrder || (await loadAdminOrder(order.MaDonHang)),
    tracking: {
      orderCode: detail?.order_code || order.MaVanDon,
      status: ghnStatus,
      statusLabel: ghnStatusLabel(ghnStatus),
      leadtime: detail?.leadtime || null,
      log: Array.isArray(detail?.log) ? detail.log : [],
    },
  };
}

export async function getOrderTracking(userId, orderId, isStaffOrAdmin = false, fetchImpl) {
  const where = isStaffOrAdmin ? { MaDonHang: orderId } : { MaDonHang: orderId, MaTaiKhoan: userId };
  const order = await db.DonHang.findOne({ where });
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (!order.MaVanDon) {
    return {
      orderCode: null,
      carrier: order.DonViVanChuyen || null,
      status: order.TrangThaiGHN || null,
      statusLabel: ghnStatusLabel(order.TrangThaiGHN),
      expectedDeliveryTime: order.ThoiGianGiaoDuKien || null,
      log: [],
    };
  }

  const config = getGhnConfig();
  if (!config.configured || (order.DonViVanChuyen && order.DonViVanChuyen.toUpperCase() !== 'GHN')) {
    return {
      orderCode: order.MaVanDon,
      carrier: order.DonViVanChuyen || 'GHN',
      status: order.TrangThaiGHN || null,
      statusLabel: ghnStatusLabel(order.TrangThaiGHN),
      expectedDeliveryTime: order.ThoiGianGiaoDuKien || null,
      log: [],
    };
  }

  const detail = await ghnRequest('/shiip/public-api/v2/shipping-order/detail', {
    method: 'POST',
    body: { order_code: order.MaVanDon },
    withShopId: true,
    fetchImpl,
  });

  const ghnStatus = detail?.status || order.TrangThaiGHN || '';
  if (ghnStatus && ghnStatus !== order.TrangThaiGHN) {
    await applyGhnStatusUpdate(order.MaDonHang, ghnStatus, { expectedDeliveryTime: detail?.leadtime || null });
  }

  return {
    orderCode: detail?.order_code || order.MaVanDon,
    carrier: 'GHN',
    status: ghnStatus,
    statusLabel: ghnStatusLabel(ghnStatus),
    expectedDeliveryTime: detail?.leadtime || order.ThoiGianGiaoDuKien || null,
    log: Array.isArray(detail?.log) ? detail.log : [],
  };
}

export async function cancelGhnShipment(actorId, orderId, fetchImpl) {
  const order = await db.DonHang.findByPk(orderId);
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (!order.MaVanDon) fail(422, 'NO_TRACKING_CODE', 'Đơn hàng chưa có mã vận đơn GHN');

  await ghnRequest('/shiip/public-api/v2/switch-status/cancel', {
    method: 'POST',
    body: { order_codes: [order.MaVanDon] },
    withShopId: true,
    fetchImpl,
  });

  const updatedOrder = await db.sequelize.transaction(async transaction => {
    const locked = await db.DonHang.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    const prevStatus = locked.TrangThai;
    await locked.update({
      TrangThaiGHN: 'cancel',
      TrangThai: prevStatus === 'DANG_GIAO' ? 'DANG_CHUAN_BI' : prevStatus,
    }, { transaction });

    await db.LichSuDonHang.create({
      MaDonHang: locked.MaDonHang,
      TrangThaiCu: prevStatus,
      TrangThaiMoi: prevStatus === 'DANG_GIAO' ? 'DANG_CHUAN_BI' : prevStatus,
      MaNguoiThucHien: actorId,
      GhiChu: `Đã hủy vận đơn GHN ${locked.MaVanDon}`,
    }, { transaction });

    return loadAdminOrder(locked.MaDonHang, transaction);
  });

  return updatedOrder;
}

export async function handleGhnWebhook(payload, headers = {}) {
  const { webhookToken } = getGhnSecrets();
  if (webhookToken) {
    const provided = String(headers['x-ghn-token'] || headers['token'] || headers['authorization'] || '').replace(/^Bearer\s+/i, '').trim();
    if (!provided || !constantTimeEquals(provided, webhookToken)) {
      fail(401, 'INVALID_WEBHOOK_TOKEN', 'Webhook token không hợp lệ');
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', 'Payload webhook GHN phải là JSON object');
  }

  const orderCode = typeof payload.OrderCode === 'string' ? payload.OrderCode.trim() : '';
  const clientOrderCode = typeof payload.ClientOrderCode === 'string' ? payload.ClientOrderCode.trim() : '';
  const status = typeof payload.Status === 'string' ? payload.Status.trim() : '';

  if ((!orderCode && !clientOrderCode) || !status) {
    fail(400, 'INVALID_WEBHOOK_PAYLOAD', 'Thiếu OrderCode/ClientOrderCode hoặc Status');
  }

  const order = await db.DonHang.findOne({
    where: orderCode ? { MaVanDon: orderCode } : { SoDon: clientOrderCode },
  }) || (clientOrderCode ? await db.DonHang.findOne({ where: { SoDon: clientOrderCode } }) : null);

  if (!order) {
    return { matched: false, orderCode, clientOrderCode, status };
  }

  const noteParts = [`GHN webhook: ${ghnStatusLabel(status)} (${status})`];
  if (payload.Description) noteParts.push(String(payload.Description).slice(0, 200));
  if (payload.Reason) noteParts.push(`Lý do: ${String(payload.Reason).slice(0, 200)}`);

  const updated = await applyGhnStatusUpdate(order.MaDonHang, status, {
    actorId: null,
    reasonNote: noteParts.join(' — '),
  });

  return {
    matched: true,
    orderId: order.MaDonHang,
    orderNumber: order.SoDon,
    orderCode: order.MaVanDon || orderCode,
    ghnStatus: status.toLowerCase(),
    orderStatus: updated?.TrangThai || order.TrangThai,
  };
}

export default {
  getGhnConfig,
  clearMasterDataCache,
  ghnRequest,
  getProvinces,
  getDistricts,
  getWards,
  getAvailableServices,
  calculateShippingFee,
  mapGhnStatusToOrderStatus,
  ghnStatusLabel,
  createGhnShipment,
  syncGhnShipment,
  getOrderTracking,
  cancelGhnShipment,
  handleGhnWebhook,
};
