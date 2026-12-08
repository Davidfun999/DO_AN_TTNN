module.exports = (sequelize, D) => sequelize.define('ChiTietGioHang', {
  MaGioHang: { type: D.INTEGER, primaryKey: true },
  MaBienThe: { type: D.INTEGER, primaryKey: true },
  SoLuong: { type: D.INTEGER, allowNull: false, defaultValue: 1 },
}, { tableName: 'chi_tiet_gio_hang', timestamps: false });
