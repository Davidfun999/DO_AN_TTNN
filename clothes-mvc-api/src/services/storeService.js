import { Op } from 'sequelize';
import db from '../database/models';
import { fail, integer, pagination, queryFields, searchWhere } from './serviceSupport';

function collectDescendantCategoryIds(categories, rootId) {
  const byParent = new Map();
  for (const cat of categories) {
    const parentKey = cat.MaDanhMucCha ?? 'root';
    if (!byParent.has(parentKey)) byParent.set(parentKey, []);
    byParent.get(parentKey).push(cat.MaDanhMuc);
  }
  const result = new Set([rootId]);
  const stack = [rootId];
  while (stack.length) {
    const current = stack.pop();
    for (const childId of byParent.get(current) || []) {
      if (!result.has(childId)) {
        result.add(childId);
        stack.push(childId);
      }
    }
  }
  return [...result];
}

async function enrichProducts(products) {
  const productIds = products.map(p => p.MaSanPham);
  if (!productIds.length) return [];

  const [images, variants] = await Promise.all([
    db.AnhSanPham.findAll({
      where: { MaSanPham: productIds, DangSuDung: true },
      order: [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']],
    }),
    db.BienTheSanPham.findAll({
      where: { MaSanPham: productIds, DangBan: true },
      include: [
        { model: db.MauSac, as: 'MauSac' },
        { model: db.KichCo, as: 'KichCo' },
      ],
      order: [['MaBienThe', 'ASC']],
    }),
  ]);

  const coverByProduct = new Map();
  for (const img of images) {
    if (!coverByProduct.has(img.MaSanPham)) coverByProduct.set(img.MaSanPham, img);
  }

  const statsByProduct = new Map();
  for (const v of variants) {
    const price = BigInt(v.GiaBan);
    let stats = statsByProduct.get(v.MaSanPham);
    if (!stats) {
      stats = { min: price, max: price, count: 0, totalStock: 0, colors: new Map() };
      statsByProduct.set(v.MaSanPham, stats);
    }
    if (price < stats.min) stats.min = price;
    if (price > stats.max) stats.max = price;
    stats.count += 1;
    stats.totalStock += v.SoLuongTon;
    if (v.MauSac && !stats.colors.has(v.MauSac.MaMau)) {
      stats.colors.set(v.MauSac.MaMau, {
        MaMau: v.MauSac.MaMau,
        TenMau: v.MauSac.TenMau,
        MaHex: v.MauSac.MaHex,
      });
    }
  }

  return products.map(product => {
    const plain = product.get ? product.get({ plain: true }) : product;
    const stats = statsByProduct.get(plain.MaSanPham);
    return {
      MaSanPham: plain.MaSanPham,
      MaDanhMuc: plain.MaDanhMuc,
      MaHang: plain.MaHang,
      TenSanPham: plain.TenSanPham,
      MoTa: plain.MoTa,
      DanhMuc: plain.DanhMuc ? { MaDanhMuc: plain.DanhMuc.MaDanhMuc, TenDanhMuc: plain.DanhMuc.TenDanhMuc } : null,
      AnhDaiDien: coverByProduct.get(plain.MaSanPham) || null,
      GiaMin: stats ? stats.min.toString() : null,
      GiaMax: stats ? stats.max.toString() : null,
      SoBienThe: stats ? stats.count : 0,
      TongTonKho: stats ? stats.totalStock : 0,
      MauSacs: stats ? [...stats.colors.values()] : [],
    };
  });
}

async function home() {
  const [categories, products] = await Promise.all([
    db.DanhMuc.findAll({
      where: { DangHienThi: true },
      order: [['MaDanhMuc', 'ASC']],
    }),
    db.SanPham.findAll({
      where: { TrangThai: 'DANG_BAN' },
      include: [{ model: db.DanhMuc, as: 'DanhMuc', where: { DangHienThi: true }, required: true }],
      order: [['MaSanPham', 'DESC']],
      limit: 8,
    }),
  ]);

  const featuredProducts = await enrichProducts(products);
  return { categories, featuredProducts };
}

async function filters() {
  const [categories, colors, sizes] = await Promise.all([
    db.DanhMuc.findAll({ where: { DangHienThi: true }, order: [['MaDanhMuc', 'ASC']] }),
    db.MauSac.findAll({ order: [['MaMau', 'ASC']] }),
    db.KichCo.findAll({ order: [['ThuTu', 'ASC'], ['MaKichCo', 'ASC']] }),
  ]);
  return { categories, colors, sizes };
}

async function listProducts(query = {}) {
  queryFields(query, ['q', 'MaDanhMuc', 'MaMau', 'MaKichCo', 'GiaMin', 'GiaMax', 'sort', 'page', 'limit']);
  const { page, limit, offset } = pagination(query);
  const sort = query.sort || 'newest';
  if (!['newest', 'price_asc', 'price_desc', 'name_asc'].includes(sort)) {
    fail(400, 'INVALID_QUERY', 'sort không hợp lệ', 'sort');
  }

  const visibleCategories = await db.DanhMuc.findAll({ where: { DangHienThi: true } });
  const visibleCategoryIds = new Set(visibleCategories.map(c => c.MaDanhMuc));

  const where = {
    TrangThai: 'DANG_BAN',
    ...searchWhere(query.q, ['TenSanPham', 'MaHang', 'MoTa']),
  };

  if (query.MaDanhMuc !== undefined && query.MaDanhMuc !== '') {
    const catId = integer(query.MaDanhMuc, 'MaDanhMuc', { min: 1, status: 400 });
    if (!visibleCategoryIds.has(catId)) {
      return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
    }
    const targetIds = collectDescendantCategoryIds(visibleCategories, catId);
    where.MaDanhMuc = { [Op.in]: targetIds };
  } else {
    where.MaDanhMuc = { [Op.in]: [...visibleCategoryIds] };
  }

  const hasVariantFilter =
    (query.MaMau !== undefined && query.MaMau !== '') ||
    (query.MaKichCo !== undefined && query.MaKichCo !== '') ||
    (query.GiaMin !== undefined && query.GiaMin !== '') ||
    (query.GiaMax !== undefined && query.GiaMax !== '');

  if (hasVariantFilter) {
    const variantWhere = { DangBan: true };
    if (query.MaMau !== undefined && query.MaMau !== '') {
      variantWhere.MaMau = integer(query.MaMau, 'MaMau', { min: 1, status: 400 });
    }
    if (query.MaKichCo !== undefined && query.MaKichCo !== '') {
      variantWhere.MaKichCo = integer(query.MaKichCo, 'MaKichCo', { min: 1, status: 400 });
    }
    const priceWhere = {};
    if (query.GiaMin !== undefined && query.GiaMin !== '') {
      if (!/^\d{1,18}$/.test(query.GiaMin)) fail(400, 'INVALID_QUERY', 'GiaMin phải là số nguyên không âm', 'GiaMin');
      priceWhere[Op.gte] = query.GiaMin;
    }
    if (query.GiaMax !== undefined && query.GiaMax !== '') {
      if (!/^\d{1,18}$/.test(query.GiaMax)) fail(400, 'INVALID_QUERY', 'GiaMax phải là số nguyên không âm', 'GiaMax');
      priceWhere[Op.lte] = query.GiaMax;
    }
    if (Object.getOwnPropertySymbols(priceWhere).length) {
      variantWhere.GiaBan = priceWhere;
    }

    const matchedVariants = await db.BienTheSanPham.findAll({
      where: variantWhere,
      attributes: ['MaSanPham'],
      group: ['MaSanPham'],
    });
    const matchedIds = matchedVariants.map(v => v.MaSanPham);
    if (!matchedIds.length) {
      return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
    }
    where.MaSanPham = { [Op.in]: matchedIds };
  }

  const allMatching = await db.SanPham.findAll({
    where,
    include: [{ model: db.DanhMuc, as: 'DanhMuc' }],
    order: sort === 'name_asc' ? [['TenSanPham', 'ASC'], ['MaSanPham', 'DESC']] : [['MaSanPham', 'DESC']],
  });

  const enriched = await enrichProducts(allMatching);
  if (sort === 'price_asc' || sort === 'price_desc') {
    enriched.sort((a, b) => {
      if (a.GiaMin == null && b.GiaMin == null) return b.MaSanPham - a.MaSanPham;
      if (a.GiaMin == null) return 1;
      if (b.GiaMin == null) return -1;
      const diff = BigInt(a.GiaMin) - BigInt(b.GiaMin);
      if (diff === 0n) return b.MaSanPham - a.MaSanPham;
      return sort === 'price_asc' ? (diff < 0n ? -1 : 1) : (diff > 0n ? -1 : 1);
    });
  }

  const total = enriched.length;
  const pageItems = enriched.slice(offset, offset + limit);
  return {
    data: pageItems,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

async function getProductDetail(productId) {
  const product = await db.SanPham.findOne({
    where: { MaSanPham: productId, TrangThai: 'DANG_BAN' },
    include: [{ model: db.DanhMuc, as: 'DanhMuc', where: { DangHienThi: true }, required: true }],
  });
  if (!product) fail(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm đang bán');

  const [images, variants, relatedRaw] = await Promise.all([
    db.AnhSanPham.findAll({
      where: { MaSanPham: productId, DangSuDung: true },
      order: [['ThuTu', 'ASC'], ['MaAnhSanPham', 'ASC']],
    }),
    db.BienTheSanPham.findAll({
      where: { MaSanPham: productId, DangBan: true },
      include: [
        { model: db.MauSac, as: 'MauSac' },
        { model: db.KichCo, as: 'KichCo' },
        { model: db.AnhSanPham, as: 'AnhSanPham' },
      ],
      order: [['MaBienThe', 'ASC']],
    }),
    db.SanPham.findAll({
      where: {
        MaDanhMuc: product.MaDanhMuc,
        MaSanPham: { [Op.ne]: productId },
        TrangThai: 'DANG_BAN',
      },
      include: [{ model: db.DanhMuc, as: 'DanhMuc' }],
      order: [['MaSanPham', 'DESC']],
      limit: 4,
    }),
  ]);

  const relatedProducts = await enrichProducts(relatedRaw);
  const plain = product.get({ plain: true });

  let minPrice = null;
  let maxPrice = null;
  let totalStock = 0;
  for (const v of variants) {
    const p = BigInt(v.GiaBan);
    if (minPrice === null || p < minPrice) minPrice = p;
    if (maxPrice === null || p > maxPrice) maxPrice = p;
    totalStock += v.SoLuongTon;
  }

  return {
    MaSanPham: plain.MaSanPham,
    MaDanhMuc: plain.MaDanhMuc,
    MaHang: plain.MaHang,
    TenSanPham: plain.TenSanPham,
    MoTa: plain.MoTa,
    DanhMuc: plain.DanhMuc ? { MaDanhMuc: plain.DanhMuc.MaDanhMuc, TenDanhMuc: plain.DanhMuc.TenDanhMuc } : null,
    GiaMin: minPrice !== null ? minPrice.toString() : null,
    GiaMax: maxPrice !== null ? maxPrice.toString() : null,
    TongTonKho: totalStock,
    Anhs: images,
    BienThes: variants,
    SanPhamLienQuan: relatedProducts,
  };
}

export default { home, filters, listProducts, getProductDetail };
