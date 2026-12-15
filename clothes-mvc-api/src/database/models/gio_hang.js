module.exports = (sequelize, D) => sequelize.define('GioHang', {
  MaGioHang: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaTaiKhoan: { type: D.INTEGER, allowNull: true },
  MaPhienBam: { type: D.STRING(128), allowNull: true },
  TrangThai: { type: D.STRING(20), allowNull: false, defaultValue: 'DANG_HOAT_DONG' },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
  NgayCapNhat: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'gio_hang', timestamps: false });
