module.exports = (sequelize, D) => sequelize.define('LichSuDonHang', {
  MaLichSu: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaDonHang: { type: D.INTEGER, allowNull: false },
  TrangThaiCu: { type: D.STRING(30), allowNull: true },
  TrangThaiMoi: { type: D.STRING(30), allowNull: false },
  MaNguoiThucHien: { type: D.INTEGER, allowNull: true },
  GhiChu: { type: D.STRING(500), allowNull: true },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'lich_su_don_hang', timestamps: false });
