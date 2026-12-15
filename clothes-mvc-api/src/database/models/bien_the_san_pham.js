module.exports = (sequelize, D) => sequelize.define('BienTheSanPham', {
  MaBienThe: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaSanPham: { type: D.INTEGER, allowNull: false },
  MaAnhSanPham: { type: D.INTEGER, allowNull: true },
  MaMau: { type: D.INTEGER, allowNull: false },
  MaKichCo: { type: D.INTEGER, allowNull: false },
  SKU: { type: D.STRING(60), allowNull: false, unique: true },
  GiaBan: { type: D.DECIMAL(18, 0), allowNull: false },
  SoLuongTon: { type: D.INTEGER, allowNull: false, defaultValue: 0 },
  NguongCanhBao: { type: D.INTEGER, allowNull: false, defaultValue: 5 },
  DangBan: { type: D.BOOLEAN, allowNull: false, defaultValue: true },
  PhienBan: { type: D.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
}, { tableName: 'bien_the_san_pham', timestamps: false });
