module.exports = (sequelize, D) => sequelize.define('SanPham', {
  MaSanPham: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaDanhMuc: { type: D.INTEGER, allowNull: false },
  MaHang: { type: D.STRING(40), allowNull: false, unique: true },
  TenSanPham: { type: D.STRING(180), allowNull: false },
  MoTa: { type: D.TEXT('long'), allowNull: true },
  HoTroThuDo: { type: D.BOOLEAN, allowNull: false, defaultValue: false },
  TrangThai: { type: D.STRING(20), allowNull: false, defaultValue: 'DANG_BAN' },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
  NgayCapNhat: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'san_pham', timestamps: false });
