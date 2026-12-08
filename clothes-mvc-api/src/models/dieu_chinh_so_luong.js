module.exports = (sequelize, D) => sequelize.define('DieuChinhSoLuong', {
  MaDieuChinh: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaBienThe: { type: D.INTEGER, allowNull: false },
  SoLuongTruoc: { type: D.INTEGER, allowNull: false },
  SoLuongSau: { type: D.INTEGER, allowNull: false },
  LyDo: { type: D.STRING(255), allowNull: false },
  MaNguoiThucHien: { type: D.INTEGER, allowNull: true },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'dieu_chinh_so_luong', timestamps: false });
