const path = require('node:path');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env'), quiet: true });
const { Sequelize, DataTypes } = require('sequelize');
const config = require('../../config/config.json');
const defaults = config[process.env.NODE_ENV || 'development'] || config.development;
const sequelize = new Sequelize(
  process.env.DB_NAME || defaults.database,
  process.env.DB_USER ?? defaults.username,
  process.env.DB_PASSWORD ?? defaults.password,
  {
    host: process.env.DB_HOST || defaults.host,
    port: Number(process.env.DB_PORT || defaults.port),
    dialect: process.env.DB_DIALECT || defaults.dialect,
    timezone: process.env.DB_TIMEZONE || defaults.timezone,
    logging: false,
    dialectOptions: { charset: 'utf8mb4', connectTimeout: 5000, supportBigNumbers: true, bigNumberStrings: true },
    pool: { max: 10, min: 0, acquire: 10000, idle: 10000 },
  },
);
const db = { sequelize, Sequelize };
for (const file of [
  'danh_muc',
  'kich_co',
  'mau_sac',
  'san_pham',
  'anh_san_pham',
  'bien_the_san_pham',
  'vai_tro',
  'quyen',
  'vai_tro_quyen',
  'tai_khoan',
  'dia_chi',
  'gio_hang',
  'chi_tiet_gio_hang',
  'don_hang',
  'chi_tiet_don_hang',
  'lich_su_don_hang',
  'yeu_cau_huy_don',
  'dieu_chinh_so_luong',
  'sepay_webhook_transaction',
]) {
  const model = require(`./${file}`)(sequelize, DataTypes);
  db[model.name] = model;
}
const relate = (parent, child, foreignKey, parentAlias, childrenAlias) => {
  child.belongsTo(parent, { foreignKey, as: parentAlias, constraints: false });
  parent.hasMany(child, { foreignKey, as: childrenAlias, constraints: false });
};
relate(db.DanhMuc, db.DanhMuc, 'MaDanhMucCha', 'DanhMucCha', 'DanhMucCon');
relate(db.DanhMuc, db.SanPham, 'MaDanhMuc', 'DanhMuc', 'SanPhams');
relate(db.SanPham, db.AnhSanPham, 'MaSanPham', 'SanPham', 'Anhs');
relate(db.SanPham, db.BienTheSanPham, 'MaSanPham', 'SanPham', 'BienThes');
relate(db.MauSac, db.BienTheSanPham, 'MaMau', 'MauSac', 'BienThes');
relate(db.KichCo, db.BienTheSanPham, 'MaKichCo', 'KichCo', 'BienThes');
// The existing composite FK remains enforced by MySQL; this association is for reads only.
relate(db.AnhSanPham, db.BienTheSanPham, 'MaAnhSanPham', 'AnhSanPham', 'BienThes');

// Role & permission associations
db.VaiTro.belongsToMany(db.Quyen, { through: db.VaiTroQuyen, foreignKey: 'MaVaiTro', otherKey: 'MaQuyen', as: 'Quyens', constraints: false });
db.Quyen.belongsToMany(db.VaiTro, { through: db.VaiTroQuyen, foreignKey: 'MaQuyen', otherKey: 'MaVaiTro', as: 'VaiTros', constraints: false });
relate(db.VaiTro, db.TaiKhoan, 'MaVaiTro', 'VaiTro', 'TaiKhoans');
relate(db.TaiKhoan, db.DiaChi, 'MaTaiKhoan', 'TaiKhoan', 'DiaChis');

// Cart associations
relate(db.TaiKhoan, db.GioHang, 'MaTaiKhoan', 'TaiKhoan', 'GioHangs');
relate(db.GioHang, db.ChiTietGioHang, 'MaGioHang', 'GioHang', 'ChiTiets');
relate(db.BienTheSanPham, db.ChiTietGioHang, 'MaBienThe', 'BienThe', 'ChiTietGioHangs');

// Order, history, cancel request & stock adjustment associations
relate(db.TaiKhoan, db.DonHang, 'MaTaiKhoan', 'TaiKhoan', 'DonHangs');
relate(db.DonHang, db.ChiTietDonHang, 'MaDonHang', 'DonHang', 'ChiTiets');
relate(db.BienTheSanPham, db.ChiTietDonHang, 'MaBienThe', 'BienThe', 'ChiTietDonHangs');
relate(db.DonHang, db.LichSuDonHang, 'MaDonHang', 'DonHang', 'LichSus');
relate(db.TaiKhoan, db.LichSuDonHang, 'MaNguoiThucHien', 'NguoiThucHien', 'LichSuDonHangs');
relate(db.DonHang, db.YeuCauHuyDon, 'MaDonHang', 'DonHang', 'YeuCauHuyDons');
relate(db.TaiKhoan, db.YeuCauHuyDon, 'MaTaiKhoan', 'TaiKhoan', 'YeuCauHuyDons');
relate(db.TaiKhoan, db.YeuCauHuyDon, 'MaNguoiXuLy', 'NguoiXuLy', 'YeuCauHuyDaXuLys');
relate(db.BienTheSanPham, db.DieuChinhSoLuong, 'MaBienThe', 'BienThe', 'DieuChinhSoLuongs');
relate(db.TaiKhoan, db.DieuChinhSoLuong, 'MaNguoiThucHien', 'NguoiThucHien', 'DieuChinhSoLuongs');
module.exports = db;
