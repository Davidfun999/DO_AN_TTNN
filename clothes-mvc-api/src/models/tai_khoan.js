module.exports = (sequelize, D) => sequelize.define('TaiKhoan', {
  MaTaiKhoan: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaVaiTro: { type: D.INTEGER, allowNull: false },
  TenDangNhap: { type: D.STRING(60), allowNull: false, unique: true },
  HoTen: { type: D.STRING(120), allowNull: false },
  Email: { type: D.STRING(150), allowNull: false, unique: true },
  SoDienThoai: { type: D.STRING(20), allowNull: true },
  MatKhauBam: { type: D.STRING(255), allowNull: false },
  TrangThai: { type: D.STRING(20), allowNull: false, defaultValue: 'HOAT_DONG' },
  NgayTao: { type: D.DATE, allowNull: false, defaultValue: sequelize.literal('CURRENT_TIMESTAMP') },
}, { tableName: 'tai_khoan', timestamps: false });
