module.exports = (sequelize, D) => sequelize.define('ChiTietDonHang', {
  MaCTDonHang: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaDonHang: { type: D.INTEGER, allowNull: false },
  MaBienThe: { type: D.INTEGER, allowNull: false },
  TenSanPhamChupLai: { type: D.STRING(180), allowNull: false },
  MauChupLai: { type: D.STRING(60), allowNull: false },
  KichCoChupLai: { type: D.STRING(30), allowNull: false },
  SoLuong: { type: D.INTEGER, allowNull: false },
  DonGia: { type: D.DECIMAL(18, 0), allowNull: false },
}, { tableName: 'chi_tiet_don_hang', timestamps: false });
