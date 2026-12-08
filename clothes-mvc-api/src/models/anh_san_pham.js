module.exports = (sequelize, D) => sequelize.define('AnhSanPham', {
  MaAnhSanPham: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaSanPham: { type: D.INTEGER, allowNull: false },
  DuongDan: { type: D.STRING(1024), allowNull: false },
  ThuTu: { type: D.INTEGER, allowNull: false, defaultValue: 0 },
  DungChoThuDo: { type: D.BOOLEAN, allowNull: false, defaultValue: false },
  DangSuDung: { type: D.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'anh_san_pham', timestamps: false });
