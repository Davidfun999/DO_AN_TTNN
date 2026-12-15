module.exports = (sequelize, D) => sequelize.define('YeuCauHuyDon', {
  MaYeuCauHuy: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaDonHang: { type: D.INTEGER, allowNull: false },
  MaTaiKhoan: { type: D.INTEGER, allowNull: false },
  LyDo: { type: D.STRING(500), allowNull: false },
  TrangThai: { type: D.STRING(30), allowNull: false, defaultValue: 'CHO_XU_LY' },
  MaNguoiXuLy: { type: D.INTEGER, allowNull: true },
  GhiChuXuLy: { type: D.STRING(500), allowNull: true },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'yeu_cau_huy_don', timestamps: false });
