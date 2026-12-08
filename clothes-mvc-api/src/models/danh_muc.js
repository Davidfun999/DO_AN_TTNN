module.exports = (sequelize, D) => sequelize.define('DanhMuc', {
  MaDanhMuc: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaDanhMucCha: { type: D.INTEGER, allowNull: true },
  TenDanhMuc: { type: D.STRING(100), allowNull: false },
  DangHienThi: { type: D.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'danh_muc', timestamps: false });
