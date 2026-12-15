import crypto from 'node:crypto';
import db from '../database/models';
import { fail, fields, id, integer } from './serviceSupport';

const ACTIVE_CART_STATUS = 'DANG_HOAT_DONG';

function hashSession(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  return crypto.createHash('sha256').update(trimmed).digest('hex');
}

function resolveIdentity(context = {}) {
  const userId = context.userId || null;
  const sessionHash = hashSession(context.sessionId);
  if (!userId && !sessionHash) {
    fail(400, 'CART_SESSION_REQUIRED', 'Thiếu thông tin phiên giỏ hàng (X-Cart-Session hoặc đăng nhập)');
  }
  return { userId, sessionHash };
}

async function mergeGuestCartIfNeeded(userId, sessionHash, transaction) {
  if (!userId || !sessionHash) return;
  const guestCart = await db.GioHang.findOne({
    where: { MaTaiKhoan: null, MaPhienBam: sessionHash, TrangThai: ACTIVE_CART_STATUS },
    transaction,
  });
  if (!guestCart) return;

  const guestItems = await db.ChiTietGioHang.findAll({
    where: { MaGioHang: guestCart.MaGioHang },
    transaction,
  });

  if (!guestItems.length) {
    await guestCart.update({ TrangThai: 'DA_GOP' }, { transaction });
    return;
  }

  let userCart = await db.GioHang.findOne({
    where: { MaTaiKhoan: userId, TrangThai: ACTIVE_CART_STATUS },
    transaction,
  });
  if (!userCart) {
    await guestCart.update({ MaTaiKhoan: userId }, { transaction });
    return;
  }

  for (const item of guestItems) {
    const variant = await db.BienTheSanPham.findByPk(item.MaBienThe, { transaction });
    if (!variant || !variant.DangBan || variant.SoLuongTon <= 0) continue;
    const existing = await db.ChiTietGioHang.findOne({
      where: { MaGioHang: userCart.MaGioHang, MaBienThe: item.MaBienThe },
      transaction,
    });
    const nextQty = Math.min(variant.SoLuongTon, (existing ? existing.SoLuong : 0) + item.SoLuong);
    if (nextQty <= 0) continue;
    if (existing) {
      await existing.update({ SoLuong: nextQty }, { transaction });
    } else {
      await db.ChiTietGioHang.create({
        MaGioHang: userCart.MaGioHang,
        MaBienThe: item.MaBienThe,
        SoLuong: nextQty,
      }, { transaction });
    }
  }

  await db.ChiTietGioHang.destroy({ where: { MaGioHang: guestCart.MaGioHang }, transaction });
  await guestCart.update({ TrangThai: 'DA_GOP' }, { transaction });
}

async function findActiveCart({ userId, sessionHash }, createIfMissing, transaction) {
  if (userId) {
    await mergeGuestCartIfNeeded(userId, sessionHash, transaction);
  }
  const where = userId
    ? { MaTaiKhoan: userId, TrangThai: ACTIVE_CART_STATUS }
    : { MaTaiKhoan: null, MaPhienBam: sessionHash, TrangThai: ACTIVE_CART_STATUS };

  let cart = await db.GioHang.findOne({ where, order: [['MaGioHang', 'DESC']], transaction });
  if (!cart && createIfMissing) {
    cart = await db.GioHang.create({
      MaTaiKhoan: userId || null,
      MaPhienBam: userId ? null : sessionHash,
      TrangThai: ACTIVE_CART_STATUS,
    }, { transaction });
  }
  return cart;
}

async function formatCart(cart, transaction) {
  if (!cart) {
    return { MaGioHang: null, TongSoLuong: 0, TongTienHang: '0', items: [] };
  }
  const rows = await db.ChiTietGioHang.findAll({
    where: { MaGioHang: cart.MaGioHang },
    include: [{
      model: db.BienTheSanPham,
      as: 'BienThe',
      include: [
        { model: db.SanPham, as: 'SanPham' },
        { model: db.MauSac, as: 'MauSac' },
        { model: db.KichCo, as: 'KichCo' },
        { model: db.AnhSanPham, as: 'AnhSanPham' },
      ],
    }],
    order: [['MaBienThe', 'ASC']],
    transaction,
  });

  let totalQty = 0;
  let totalAmount = 0n;
  const items = [];

  for (const row of rows) {
    const v = row.BienThe;
    if (!v) continue;
    const lineTotal = BigInt(v.GiaBan) * BigInt(row.SoLuong);
    totalQty += row.SoLuong;
    totalAmount += lineTotal;
    items.push({
      MaBienThe: row.MaBienThe,
      SoLuong: row.SoLuong,
      SKU: v.SKU,
      GiaBan: String(v.GiaBan),
      ThanhTien: lineTotal.toString(),
      SoLuongTon: v.SoLuongTon,
      DangBan: Boolean(v.DangBan),
      SanPham: v.SanPham ? {
        MaSanPham: v.SanPham.MaSanPham,
        TenSanPham: v.SanPham.TenSanPham,
        MaHang: v.SanPham.MaHang,
        TrangThai: v.SanPham.TrangThai,
      } : null,
      MauSac: v.MauSac ? { MaMau: v.MauSac.MaMau, TenMau: v.MauSac.TenMau, MaHex: v.MauSac.MaHex } : null,
      KichCo: v.KichCo ? { MaKichCo: v.KichCo.MaKichCo, TenKichCo: v.KichCo.TenKichCo } : null,
      AnhSanPham: v.AnhSanPham ? { MaAnhSanPham: v.AnhSanPham.MaAnhSanPham, DuongDan: v.AnhSanPham.DuongDan } : null,
    });
  }

  return {
    MaGioHang: cart.MaGioHang,
    TongSoLuong: totalQty,
    TongTienHang: totalAmount.toString(),
    items,
  };
}

async function getCart(context) {
  const identity = resolveIdentity(context);
  return db.sequelize.transaction(async transaction => {
    const cart = await findActiveCart(identity, false, transaction);
    return formatCart(cart, transaction);
  });
}

async function addItem(context, body) {
  const identity = resolveIdentity(context);
  const data = fields(body, ['MaBienThe', 'SoLuong'], ['MaBienThe']);
  const variantId = id(data.MaBienThe, 'MaBienThe', 422);
  const quantity = data.SoLuong === undefined ? 1 : integer(data.SoLuong, 'SoLuong', { min: 1, max: 1000 });

  return db.sequelize.transaction(async transaction => {
    const variant = await db.BienTheSanPham.findByPk(variantId, {
      include: [{ model: db.SanPham, as: 'SanPham' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!variant || !variant.DangBan || !variant.SanPham || variant.SanPham.TrangThai !== 'DANG_BAN') {
      fail(404, 'VARIANT_UNAVAILABLE', 'Biến thể sản phẩm không tồn tại hoặc đã ngừng bán');
    }

    const cart = await findActiveCart(identity, true, transaction);
    const existing = await db.ChiTietGioHang.findOne({
      where: { MaGioHang: cart.MaGioHang, MaBienThe: variantId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const nextQty = (existing ? existing.SoLuong : 0) + quantity;
    if (nextQty > variant.SoLuongTon) {
      fail(409, 'INSUFFICIENT_STOCK', variant.SoLuongTon <= 0
        ? 'Sản phẩm tạm hết hàng'
        : `Chỉ còn ${variant.SoLuongTon} sản phẩm trong kho`, 'SoLuong');
    }

    if (existing) {
      await existing.update({ SoLuong: nextQty }, { transaction });
    } else {
      await db.ChiTietGioHang.create({
        MaGioHang: cart.MaGioHang,
        MaBienThe: variantId,
        SoLuong: nextQty,
      }, { transaction });
    }

    return formatCart(cart, transaction);
  });
}

async function updateItem(context, variantId, body) {
  const identity = resolveIdentity(context);
  const data = fields(body, ['SoLuong'], ['SoLuong']);
  const quantity = integer(data.SoLuong, 'SoLuong', { min: 0, max: 1000 });

  return db.sequelize.transaction(async transaction => {
    const cart = await findActiveCart(identity, false, transaction);
    if (!cart) fail(404, 'CART_NOT_FOUND', 'Giỏ hàng đang trống');

    const existing = await db.ChiTietGioHang.findOne({
      where: { MaGioHang: cart.MaGioHang, MaBienThe: variantId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!existing) fail(404, 'CART_ITEM_NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ hàng');

    if (quantity === 0) {
      await existing.destroy({ transaction });
      return formatCart(cart, transaction);
    }

    const variant = await db.BienTheSanPham.findByPk(variantId, {
      include: [{ model: db.SanPham, as: 'SanPham' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!variant || !variant.DangBan || !variant.SanPham || variant.SanPham.TrangThai !== 'DANG_BAN') {
      fail(409, 'VARIANT_UNAVAILABLE', 'Biến thể sản phẩm đã ngừng bán');
    }
    if (quantity > variant.SoLuongTon) {
      fail(409, 'INSUFFICIENT_STOCK', variant.SoLuongTon <= 0
        ? 'Sản phẩm tạm hết hàng'
        : `Chỉ còn ${variant.SoLuongTon} sản phẩm trong kho`, 'SoLuong');
    }

    await existing.update({ SoLuong: quantity }, { transaction });
    return formatCart(cart, transaction);
  });
}

async function removeItem(context, variantId) {
  const identity = resolveIdentity(context);
  return db.sequelize.transaction(async transaction => {
    const cart = await findActiveCart(identity, false, transaction);
    if (!cart) return formatCart(null, transaction);
    await db.ChiTietGioHang.destroy({
      where: { MaGioHang: cart.MaGioHang, MaBienThe: variantId },
      transaction,
    });
    return formatCart(cart, transaction);
  });
}

async function clearCart(context) {
  const identity = resolveIdentity(context);
  return db.sequelize.transaction(async transaction => {
    const cart = await findActiveCart(identity, false, transaction);
    if (!cart) return formatCart(null, transaction);
    await db.ChiTietGioHang.destroy({ where: { MaGioHang: cart.MaGioHang }, transaction });
    return formatCart(cart, transaction);
  });
}

export default { getCart, addItem, updateItem, removeItem, clearCart };
