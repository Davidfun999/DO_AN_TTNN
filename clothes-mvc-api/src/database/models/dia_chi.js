module.exports = (sequelize, D) => sequelize.define('DiaChi', {
  MaDiaChi: { type: D.INTEGER, primaryKey: true, autoIncrement: true },
  MaTaiKhoan: { type: D.INTEGER, allowNull: false },
  TenNguoiNhan: { type: D.STRING(120), allowNull: false },
  SoDienThoai: { type: D.STRING(20), allowNull: false },
  TinhThanh: { type: D.STRING(100), allowNull: false },
  MaTinhGHN: { type: D.INTEGER, allowNull: true },
  QuanHuyen: { type: D.STRING(100), allowNull: false },
  MaQuanHuyenGHN: { type: D.INTEGER, allowNull: true },
  PhuongXa: { type: D.STRING(100), allowNull: false },
  MaPhuongXaGHN: { type: D.STRING(30), allowNull: true },
  DiaChiCuThe: { type: D.STRING(255), allowNull: false },
  MacDinh: { type: D.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'dia_chi', timestamps: false });
