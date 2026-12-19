import crypto from 'node:crypto';
import db from '../database/models';
import { getBankTransferConfig } from './payment.service';
import { calculateShippingFee, getGhnConfig } from './shipping.service';
import { fail, fields, id, integer, own, pagination, queryFields, searchWhere, string } from './serviceSupport';

const FREE_SHIPPING_THRESHOLD = 500000n;
const STANDARD_SHIPPING_FEE = 30000n;
const ALLOWED_PAYMENT_METHODS = ['COD', 'CHUYEN_KHOAN'];
const ALLOWED_ORDER_STATUSES = ['CHO_THANH_TOAN', 'CHO_XAC_NHAN', 'DA_XAC_NHAN', 'DANG_CHUAN_BI', 'DANG_GIAO', 'DA_GIAO', 'HOAN_THANH', 'DA_HUY'];
const VALID_TRANSITIONS = {
  CHO_THANH_TOAN: ['DA_XAC_NHAN', 'DA_HUY'],
  CHO_XAC_NHAN: ['DA_XAC_NHAN', 'DA_HUY'],
  DA_XAC_NHAN: ['DANG_CHUAN_BI', 'DANG_GIAO', 'DA_HUY'],
  DANG_CHUAN_BI: ['DANG_GIAO', 'DA_HUY'],
  DANG_GIAO: ['DA_GIAO', 'HOAN_THANH'],
  DA_GIAO: ['HOAN_THANH'],
  HOAN_THANH: [],
  DA_HUY: [],
};
const PHONE_PATTERN = /^[0-9+\-\s().]{8,20}$/;

function generateOrderNumber() {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `DH${datePart}-${randomPart}`;
}

function fullOrderIncludes() {
  return [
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
  ];
}

async function loadOrderDetail(orderId, userId, transaction) {
  const order = await db.DonHang.findOne({
    where: { MaDonHang: orderId, MaTaiKhoan: userId },
    include: fullOrderIncludes(),
    order: [
      [{ model: db.ChiTietDonHang, as: 'ChiTiets' }, 'MaCTDonHang', 'ASC'],
      [{ model: db.LichSuDonHang, as: 'LichSus' }, 'MaLichSu', 'ASC'],
      [{ model: db.YeuCauHuyDon, as: 'YeuCauHuyDons' }, 'MaYeuCauHuy', 'DESC'],
    ],
    transaction,
  });
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return order;
}

async function placeOrder(userId, body) {
  const data = fields(
    body,
    ['MaDiaChi', 'TenNguoiNhan', 'SoDienThoaiNhan', 'DiaChiGiaoHang', 'MaTinhGHN', 'MaQuanHuyenGHN', 'MaPhuongXaGHN', 'DichVuGHN', 'PhuongThuc', 'GhiChu', 'KhoaDatHang'],
    [],
    { nonempty: false },
  );

  const paymentMethod = own(data, 'PhuongThuc') && data.PhuongThuc !== null
    ? string(data.PhuongThuc, 'PhuongThuc', 30)
    : 'COD';
  if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
    fail(422, 'INVALID_PAYMENT_METHOD', 'PhuongThuc phải là COD hoặc CHUYEN_KHOAN', 'PhuongThuc');
  }
  if (paymentMethod === 'CHUYEN_KHOAN' && !getBankTransferConfig().configured) {
    fail(503, 'BANK_TRANSFER_NOT_CONFIGURED', 'Cửa hàng chưa cấu hình tài khoản nhận chuyển khoản');
  }

  const note = own(data, 'GhiChu') && data.GhiChu !== null && data.GhiChu !== ''
    ? string(data.GhiChu, 'GhiChu', 1000)
    : null;
  const idempotencyKey = own(data, 'KhoaDatHang') && data.KhoaDatHang !== null && data.KhoaDatHang !== ''
    ? string(data.KhoaDatHang, 'KhoaDatHang', 80)
    : null;

  return db.sequelize.transaction(async transaction => {
    if (idempotencyKey) {
      const existing = await db.DonHang.findOne({
        where: { KhoaDatHang: idempotencyKey, MaTaiKhoan: userId },
        transaction,
      });
      if (existing) return loadOrderDetail(existing.MaDonHang, userId, transaction);
    }

    let receiverName;
    let receiverPhone;
    let shippingAddress;
    let ghnProvinceId = own(data, 'MaTinhGHN') && data.MaTinhGHN !== null && data.MaTinhGHN !== ''
      ? integer(data.MaTinhGHN, 'MaTinhGHN', { min: 1 })
      : null;
    let ghnDistrictId = own(data, 'MaQuanHuyenGHN') && data.MaQuanHuyenGHN !== null && data.MaQuanHuyenGHN !== ''
      ? integer(data.MaQuanHuyenGHN, 'MaQuanHuyenGHN', { min: 1 })
      : null;
    let ghnWardCode = own(data, 'MaPhuongXaGHN') && data.MaPhuongXaGHN !== null && data.MaPhuongXaGHN !== ''
      ? string(String(data.MaPhuongXaGHN), 'MaPhuongXaGHN', 30)
      : null;
    const ghnServiceTypeId = own(data, 'DichVuGHN') && data.DichVuGHN !== null && data.DichVuGHN !== ''
      ? integer(data.DichVuGHN, 'DichVuGHN', { min: 1, max: 10 })
      : null;

    if (own(data, 'MaDiaChi') && data.MaDiaChi !== null && data.MaDiaChi !== '') {
      const addressId = id(data.MaDiaChi, 'MaDiaChi', 422);
      const saved = await db.DiaChi.findOne({
        where: { MaDiaChi: addressId, MaTaiKhoan: userId },
        transaction,
      });
      if (!saved) fail(422, 'INVALID_ADDRESS', 'Địa chỉ giao hàng không tồn tại', 'MaDiaChi');
      receiverName = saved.TenNguoiNhan;
      receiverPhone = saved.SoDienThoai;
      shippingAddress = `${saved.DiaChiCuThe}, ${saved.PhuongXa}, ${saved.QuanHuyen}, ${saved.TinhThanh}`;
      if (!ghnProvinceId && saved.MaTinhGHN) ghnProvinceId = saved.MaTinhGHN;
      if (!ghnDistrictId && saved.MaQuanHuyenGHN) ghnDistrictId = saved.MaQuanHuyenGHN;
      if (!ghnWardCode && saved.MaPhuongXaGHN) ghnWardCode = saved.MaPhuongXaGHN;
    } else {
      receiverName = string(data.TenNguoiNhan, 'TenNguoiNhan', 120);
      receiverPhone = string(data.SoDienThoaiNhan, 'SoDienThoaiNhan', 20);
      if (!PHONE_PATTERN.test(receiverPhone)) {
        fail(422, 'INVALID_PHONE', 'SoDienThoaiNhan phải dài 8–20 ký tự hợp lệ', 'SoDienThoaiNhan');
      }
      shippingAddress = string(data.DiaChiGiaoHang, 'DiaChiGiaoHang', 500);
    }

    const cart = await db.GioHang.findOne({
      where: { MaTaiKhoan: userId, TrangThai: 'DANG_HOAT_DONG' },
      order: [['MaGioHang', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!cart) fail(422, 'EMPTY_CART', 'Giỏ hàng đang trống; vui lòng thêm sản phẩm trước khi đặt hàng');

    const cartItems = await db.ChiTietGioHang.findAll({
      where: { MaGioHang: cart.MaGioHang },
      order: [['MaBienThe', 'ASC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!cartItems.length) fail(422, 'EMPTY_CART', 'Giỏ hàng đang trống; vui lòng thêm sản phẩm trước khi đặt hàng');

    const lockedVariants = [];
    let subtotal = 0n;

    for (const item of cartItems) {
      const variant = await db.BienTheSanPham.findByPk(item.MaBienThe, {
        include: [
          { model: db.SanPham, as: 'SanPham' },
          { model: db.MauSac, as: 'MauSac' },
          { model: db.KichCo, as: 'KichCo' },
        ],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!variant || !variant.DangBan || !variant.SanPham || variant.SanPham.TrangThai !== 'DANG_BAN') {
        fail(409, 'VARIANT_UNAVAILABLE', `Sản phẩm ${variant?.SKU || `#${item.MaBienThe}`} hiện đã ngừng bán`);
      }
      if (item.SoLuong > variant.SoLuongTon) {
        fail(409, 'INSUFFICIENT_STOCK', `Sản phẩm ${variant.SanPham.TenSanPham} (${variant.SKU}) chỉ còn ${variant.SoLuongTon} sản phẩm trong kho`);
      }
      subtotal += BigInt(variant.GiaBan) * BigInt(item.SoLuong);
      lockedVariants.push({ item, variant });
    }

    let shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0n : STANDARD_SHIPPING_FEE;
    const ghnConfig = getGhnConfig();
    if (subtotal < FREE_SHIPPING_THRESHOLD && ghnConfig.configured && ghnDistrictId && ghnWardCode) {
      try {
        const totalQty = lockedVariants.reduce((sum, entry) => sum + Number(entry.item.SoLuong || 0), 0) || 1;
        const feeResult = await calculateShippingFee({
          toDistrictId: ghnDistrictId,
          toWardCode: ghnWardCode,
          weight: Math.max(200, totalQty * ghnConfig.defaultWeightGram),
          subtotal: subtotal.toString(),
          serviceTypeId: ghnServiceTypeId || 2,
        });
        shippingFee = BigInt(feeResult.fee || '0');
      } catch {
        shippingFee = STANDARD_SHIPPING_FEE;
      }
    }
    const discount = 0n;
    const totalPayable = subtotal - discount + shippingFee;
    const orderNumber = generateOrderNumber();

    const initialStatus = paymentMethod === 'CHUYEN_KHOAN' ? 'CHO_THANH_TOAN' : 'CHO_XAC_NHAN';
    const order = await db.DonHang.create({
      SoDon: orderNumber,
      MaTaiKhoan: userId,
      KhoaDatHang: idempotencyKey,
      MaGiamGia: null,
      MaCodeChupLai: null,
      TenNguoiNhan: receiverName,
      SoDienThoaiNhan: receiverPhone,
      DiaChiGiaoHang: shippingAddress,
      MaTinhGHN: ghnProvinceId,
      MaQuanHuyenGHN: ghnDistrictId,
      MaPhuongXaGHN: ghnWardCode,
      DichVuGHN: ghnServiceTypeId,
      PhuongThuc: paymentMethod,
      TrangThai: initialStatus,
      TongTienHang: subtotal.toString(),
      TienGiamGia: discount.toString(),
      PhiVanChuyen: shippingFee.toString(),
      TongThanhToan: totalPayable.toString(),
      GhiChu: note,
    }, { transaction });

    for (const { item, variant } of lockedVariants) {
      await db.ChiTietDonHang.create({
        MaDonHang: order.MaDonHang,
        MaBienThe: variant.MaBienThe,
        TenSanPhamChupLai: variant.SanPham.TenSanPham,
        MauChupLai: variant.MauSac?.TenMau || '',
        KichCoChupLai: variant.KichCo?.TenKichCo || '',
        SoLuong: item.SoLuong,
        DonGia: String(variant.GiaBan),
      }, { transaction });

      const nextStock = variant.SoLuongTon - item.SoLuong;
      await db.BienTheSanPham.update(
        { SoLuongTon: nextStock, PhienBan: db.sequelize.literal('PhienBan + 1') },
        { where: { MaBienThe: variant.MaBienThe }, transaction },
      );

      await db.DieuChinhSoLuong.create({
        MaBienThe: variant.MaBienThe,
        SoLuongTruoc: variant.SoLuongTon,
        SoLuongSau: nextStock,
        LyDo: `Đặt đơn hàng ${orderNumber}`,
        MaNguoiThucHien: userId,
      }, { transaction });
    }

    await db.LichSuDonHang.create({
      MaDonHang: order.MaDonHang,
      TrangThaiCu: null,
      TrangThaiMoi: initialStatus,
      MaNguoiThucHien: userId,
      GhiChu: paymentMethod === 'CHUYEN_KHOAN'
        ? 'Khách hàng đặt đơn hàng mới (chờ chuyển khoản ngân hàng)'
        : 'Khách hàng đặt đơn hàng mới',
    }, { transaction });

    await db.ChiTietGioHang.destroy({ where: { MaGioHang: cart.MaGioHang }, transaction });
    await cart.update({ TrangThai: 'DA_DAT_HANG' }, { transaction });

    return loadOrderDetail(order.MaDonHang, userId, transaction);
  });
}

async function listOrders(userId, query = {}) {
  queryFields(query, ['TrangThai', 'page', 'limit']);
  const { page, limit, offset } = pagination(query);
  const where = { MaTaiKhoan: userId };
  if (query.TrangThai) {
    if (!ALLOWED_ORDER_STATUSES.includes(query.TrangThai)) {
      fail(400, 'INVALID_QUERY', 'TrangThai không hợp lệ', 'TrangThai');
    }
    where.TrangThai = query.TrangThai;
  }

  const { rows, count } = await db.DonHang.findAndCountAll({
    where,
    include: fullOrderIncludes(),
    order: [
      ['MaDonHang', 'DESC'],
      [{ model: db.ChiTietDonHang, as: 'ChiTiets' }, 'MaCTDonHang', 'ASC'],
      [{ model: db.LichSuDonHang, as: 'LichSus' }, 'MaLichSu', 'ASC'],
    ],
    limit,
    offset,
    distinct: true,
  });

  return {
    data: rows,
    meta: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

async function getOrder(userId, orderId) {
  return loadOrderDetail(orderId, userId);
}

async function cancelOrder(userId, orderId, body) {
  const data = fields(body, ['LyDo'], ['LyDo']);
  const reason = string(data.LyDo, 'LyDo', 500);

  return db.sequelize.transaction(async transaction => {
    const order = await db.DonHang.findOne({
      where: { MaDonHang: orderId, MaTaiKhoan: userId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');

    if (['CHO_XAC_NHAN', 'CHO_THANH_TOAN'].includes(order.TrangThai)) {
      const prevStatus = order.TrangThai;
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
            LyDo: `Hoàn tồn do hủy đơn ${order.SoDon}`,
            MaNguoiThucHien: userId,
          }, { transaction });
        }
      }

      await order.update({ TrangThai: 'DA_HUY' }, { transaction });
      await db.LichSuDonHang.create({
        MaDonHang: order.MaDonHang,
        TrangThaiCu: prevStatus,
        TrangThaiMoi: 'DA_HUY',
        MaNguoiThucHien: userId,
        GhiChu: `Khách hàng hủy đơn: ${reason}`,
      }, { transaction });
      await db.YeuCauHuyDon.create({
        MaDonHang: order.MaDonHang,
        MaTaiKhoan: userId,
        LyDo: reason,
        TrangThai: 'DA_DUYET',
        MaNguoiXuLy: userId,
        GhiChuXuLy: 'Tự động duyệt do đơn chưa xác nhận',
      }, { transaction });

      return loadOrderDetail(order.MaDonHang, userId, transaction);
    }

    if (['DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(order.TrangThai)) {
      const pendingReq = await db.YeuCauHuyDon.findOne({
        where: { MaDonHang: order.MaDonHang, TrangThai: 'CHO_XU_LY' },
        transaction,
      });
      if (pendingReq) fail(409, 'CANCEL_REQUEST_EXISTS', 'Đơn hàng đã có yêu cầu hủy đang chờ xử lý');

      await db.YeuCauHuyDon.create({
        MaDonHang: order.MaDonHang,
        MaTaiKhoan: userId,
        LyDo: reason,
        TrangThai: 'CHO_XU_LY',
      }, { transaction });
      return loadOrderDetail(order.MaDonHang, userId, transaction);
    }

    fail(409, 'CANNOT_CANCEL_ORDER', 'Không thể hủy đơn hàng ở trạng thái hiện tại');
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

async function loadAdminOrderDetail(orderId, transaction) {
  const order = await db.DonHang.findByPk(orderId, {
    include: [
      { model: db.TaiKhoan, as: 'TaiKhoan', attributes: ['MaTaiKhoan', 'TenDangNhap', 'HoTen', 'Email', 'SoDienThoai'] },
      ...fullOrderIncludes(),
    ],
    order: [
      [{ model: db.ChiTietDonHang, as: 'ChiTiets' }, 'MaCTDonHang', 'ASC'],
      [{ model: db.LichSuDonHang, as: 'LichSus' }, 'MaLichSu', 'ASC'],
      [{ model: db.YeuCauHuyDon, as: 'YeuCauHuyDons' }, 'MaYeuCauHuy', 'DESC'],
    ],
    transaction,
  });
  if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return order;
}

async function listAllOrders(query = {}) {
  queryFields(query, ['q', 'TrangThai', 'page', 'limit']);
  const { page, limit, offset } = pagination(query);
  const where = { ...searchWhere(query.q, ['SoDon', 'TenNguoiNhan', 'SoDienThoaiNhan']) };
  if (query.TrangThai) {
    if (!ALLOWED_ORDER_STATUSES.includes(query.TrangThai)) {
      fail(400, 'INVALID_QUERY', 'TrangThai không hợp lệ', 'TrangThai');
    }
    where.TrangThai = query.TrangThai;
  }

  const { rows, count } = await db.DonHang.findAndCountAll({
    where,
    include: [
      { model: db.TaiKhoan, as: 'TaiKhoan', attributes: ['MaTaiKhoan', 'TenDangNhap', 'HoTen', 'Email', 'SoDienThoai'] },
      ...fullOrderIncludes(),
    ],
    order: [
      ['MaDonHang', 'DESC'],
      [{ model: db.ChiTietDonHang, as: 'ChiTiets' }, 'MaCTDonHang', 'ASC'],
      [{ model: db.LichSuDonHang, as: 'LichSus' }, 'MaLichSu', 'ASC'],
    ],
    limit,
    offset,
    distinct: true,
  });

  return {
    data: rows,
    meta: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

async function updateOrderStatus(actorId, orderId, body) {
  const data = fields(body, ['TrangThai', 'DonViVanChuyen', 'MaVanDon', 'GhiChu'], ['TrangThai']);
  const nextStatus = string(data.TrangThai, 'TrangThai', 30);
  if (!ALLOWED_ORDER_STATUSES.includes(nextStatus)) {
    fail(422, 'INVALID_STATUS', 'TrangThai không hợp lệ', 'TrangThai');
  }
  const carrier = own(data, 'DonViVanChuyen') && data.DonViVanChuyen !== null && data.DonViVanChuyen !== ''
    ? string(data.DonViVanChuyen, 'DonViVanChuyen', 100)
    : undefined;
  const trackingCode = own(data, 'MaVanDon') && data.MaVanDon !== null && data.MaVanDon !== ''
    ? string(data.MaVanDon, 'MaVanDon', 80)
    : undefined;
  const note = own(data, 'GhiChu') && data.GhiChu !== null && data.GhiChu !== ''
    ? string(data.GhiChu, 'GhiChu', 500)
    : null;

  return db.sequelize.transaction(async transaction => {
    const order = await db.DonHang.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');

    const allowedNext = VALID_TRANSITIONS[order.TrangThai] || [];
    if (!allowedNext.includes(nextStatus)) {
      fail(409, 'INVALID_STATUS_TRANSITION', `Không thể chuyển trạng thái từ ${order.TrangThai} sang ${nextStatus}`);
    }

    if (nextStatus === 'DA_HUY') {
      await restoreOrderStock(order, actorId, `Hoàn tồn do nhân viên/admin hủy đơn ${order.SoDon}`, transaction);
    }

    const patch = { TrangThai: nextStatus };
    if (carrier !== undefined) patch.DonViVanChuyen = carrier;
    if (trackingCode !== undefined) patch.MaVanDon = trackingCode;
    await order.update(patch, { transaction });

    await db.LichSuDonHang.create({
      MaDonHang: order.MaDonHang,
      TrangThaiCu: order.TrangThai,
      TrangThaiMoi: nextStatus,
      MaNguoiThucHien: actorId,
      GhiChu: note || `Cập nhật trạng thái sang ${nextStatus}`,
    }, { transaction });

    return loadAdminOrderDetail(order.MaDonHang, transaction);
  });
}

async function resolveCancelRequest(actorId, orderId, requestId, body) {
  const data = fields(body, ['TrangThai', 'GhiChuXuLy'], ['TrangThai']);
  const decision = string(data.TrangThai, 'TrangThai', 30);
  if (!['DA_DUYET', 'TU_CHOI'].includes(decision)) {
    fail(422, 'INVALID_DECISION', 'TrangThai phải là DA_DUYET hoặc TU_CHOI', 'TrangThai');
  }
  const note = own(data, 'GhiChuXuLy') && data.GhiChuXuLy !== null && data.GhiChuXuLy !== ''
    ? string(data.GhiChuXuLy, 'GhiChuXuLy', 500)
    : null;

  return db.sequelize.transaction(async transaction => {
    const order = await db.DonHang.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) fail(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');

    const cancelReq = await db.YeuCauHuyDon.findOne({
      where: { MaYeuCauHuy: requestId, MaDonHang: orderId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!cancelReq) fail(404, 'CANCEL_REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu hủy đơn');
    if (cancelReq.TrangThai !== 'CHO_XU_LY') {
      fail(409, 'CANCEL_REQUEST_RESOLVED', 'Yêu cầu hủy đơn này đã được xử lý');
    }

    await cancelReq.update({
      TrangThai: decision,
      MaNguoiXuLy: actorId,
      GhiChuXuLy: note || (decision === 'DA_DUYET' ? 'Đã duyệt hủy đơn' : 'Từ chối yêu cầu hủy'),
    }, { transaction });

    if (decision === 'DA_DUYET' && order.TrangThai !== 'DA_HUY') {
      const prevStatus = order.TrangThai;
      await restoreOrderStock(order, actorId, `Hoàn tồn do duyệt hủy đơn ${order.SoDon}`, transaction);
      await order.update({ TrangThai: 'DA_HUY' }, { transaction });
      await db.LichSuDonHang.create({
        MaDonHang: order.MaDonHang,
        TrangThaiCu: prevStatus,
        TrangThaiMoi: 'DA_HUY',
        MaNguoiThucHien: actorId,
        GhiChu: note || `Duyệt yêu cầu hủy đơn #${requestId}`,
      }, { transaction });
    }

    return loadAdminOrderDetail(order.MaDonHang, transaction);
  });
}

export default {
  placeOrder,
  listOrders,
  getOrder,
  cancelOrder,
  listAllOrders,
  updateOrderStatus,
  resolveCancelRequest,
};
