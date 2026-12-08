-- Migration: Add account, role/permission, address, cart, order, order history,
-- cancel request, and stock adjustment tables based on ERD image 2.
-- Keeps the 6 existing catalog tables untouched.

CREATE TABLE IF NOT EXISTS `vai_tro` (
  `MaVaiTro` int(11) NOT NULL AUTO_INCREMENT,
  `TenMa` varchar(40) NOT NULL,
  `TenVaiTro` varchar(100) NOT NULL,
  PRIMARY KEY (`MaVaiTro`),
  UNIQUE KEY `uq_vai_tro_ten_ma` (`TenMa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quyen` (
  `MaQuyen` int(11) NOT NULL AUTO_INCREMENT,
  `TenMa` varchar(60) NOT NULL,
  `TenQuyen` varchar(120) NOT NULL,
  PRIMARY KEY (`MaQuyen`),
  UNIQUE KEY `uq_quyen_ten_ma` (`TenMa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vai_tro_quyen` (
  `MaVaiTro` int(11) NOT NULL,
  `MaQuyen` int(11) NOT NULL,
  PRIMARY KEY (`MaVaiTro`, `MaQuyen`),
  KEY `fk_vai_tro_quyen_quyen` (`MaQuyen`),
  CONSTRAINT `fk_vai_tro_quyen_vai_tro` FOREIGN KEY (`MaVaiTro`) REFERENCES `vai_tro` (`MaVaiTro`) ON DELETE CASCADE,
  CONSTRAINT `fk_vai_tro_quyen_quyen` FOREIGN KEY (`MaQuyen`) REFERENCES `quyen` (`MaQuyen`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tai_khoan` (
  `MaTaiKhoan` int(11) NOT NULL AUTO_INCREMENT,
  `MaVaiTro` int(11) NOT NULL,
  `TenDangNhap` varchar(60) NOT NULL,
  `HoTen` varchar(120) NOT NULL,
  `Email` varchar(150) NOT NULL,
  `SoDienThoai` varchar(20) DEFAULT NULL,
  `MatKhauBam` varchar(255) NOT NULL,
  `TrangThai` varchar(20) NOT NULL DEFAULT 'HOAT_DONG',
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaTaiKhoan`),
  UNIQUE KEY `uq_tai_khoan_ten_dang_nhap` (`TenDangNhap`),
  UNIQUE KEY `uq_tai_khoan_email` (`Email`),
  KEY `fk_tai_khoan_vai_tro` (`MaVaiTro`),
  CONSTRAINT `fk_tai_khoan_vai_tro` FOREIGN KEY (`MaVaiTro`) REFERENCES `vai_tro` (`MaVaiTro`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dia_chi` (
  `MaDiaChi` int(11) NOT NULL AUTO_INCREMENT,
  `MaTaiKhoan` int(11) NOT NULL,
  `TenNguoiNhan` varchar(120) NOT NULL,
  `SoDienThoai` varchar(20) NOT NULL,
  `TinhThanh` varchar(100) NOT NULL,
  `QuanHuyen` varchar(100) NOT NULL,
  `PhuongXa` varchar(100) NOT NULL,
  `DiaChiCuThe` varchar(255) NOT NULL,
  `MacDinh` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`MaDiaChi`),
  KEY `fk_dia_chi_tai_khoan` (`MaTaiKhoan`),
  CONSTRAINT `fk_dia_chi_tai_khoan` FOREIGN KEY (`MaTaiKhoan`) REFERENCES `tai_khoan` (`MaTaiKhoan`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gio_hang` (
  `MaGioHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaTaiKhoan` int(11) DEFAULT NULL,
  `MaPhienBam` varchar(128) DEFAULT NULL,
  `TrangThai` varchar(20) NOT NULL DEFAULT 'DANG_HOAT_DONG',
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  `NgayCapNhat` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`MaGioHang`),
  KEY `fk_gio_hang_tai_khoan` (`MaTaiKhoan`),
  KEY `idx_gio_hang_ma_phien_bam` (`MaPhienBam`),
  CONSTRAINT `fk_gio_hang_tai_khoan` FOREIGN KEY (`MaTaiKhoan`) REFERENCES `tai_khoan` (`MaTaiKhoan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chi_tiet_gio_hang` (
  `MaGioHang` int(11) NOT NULL,
  `MaBienThe` int(11) NOT NULL,
  `SoLuong` int(11) NOT NULL DEFAULT 1,
  PRIMARY KEY (`MaGioHang`, `MaBienThe`),
  KEY `fk_ct_gio_hang_bien_the` (`MaBienThe`),
  CONSTRAINT `fk_ct_gio_hang_gio_hang` FOREIGN KEY (`MaGioHang`) REFERENCES `gio_hang` (`MaGioHang`) ON DELETE CASCADE,
  CONSTRAINT `fk_ct_gio_hang_bien_the` FOREIGN KEY (`MaBienThe`) REFERENCES `bien_the_san_pham` (`MaBienThe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `don_hang` (
  `MaDonHang` int(11) NOT NULL AUTO_INCREMENT,
  `SoDon` varchar(40) NOT NULL,
  `MaTaiKhoan` int(11) DEFAULT NULL,
  `KhoaDatHang` varchar(80) DEFAULT NULL,
  `MaGiamGia` int(11) DEFAULT NULL,
  `MaCodeChupLai` varchar(50) DEFAULT NULL,
  `TenNguoiNhan` varchar(120) NOT NULL,
  `SoDienThoaiNhan` varchar(20) NOT NULL,
  `DiaChiGiaoHang` varchar(500) NOT NULL,
  `PhuongThuc` varchar(30) NOT NULL DEFAULT 'COD',
  `TrangThai` varchar(30) NOT NULL DEFAULT 'CHO_XAC_NHAN',
  `TongTienHang` decimal(18,0) NOT NULL DEFAULT 0,
  `TienGiamGia` decimal(18,0) NOT NULL DEFAULT 0,
  `PhiVanChuyen` decimal(18,0) NOT NULL DEFAULT 0,
  `TongThanhToan` decimal(18,0) NOT NULL DEFAULT 0,
  `GhiChu` text DEFAULT NULL,
  `DonViVanChuyen` varchar(100) DEFAULT NULL,
  `MaVanDon` varchar(80) DEFAULT NULL,
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaDonHang`),
  UNIQUE KEY `uq_don_hang_so_don` (`SoDon`),
  UNIQUE KEY `uq_don_hang_khoa_dat_hang` (`KhoaDatHang`),
  KEY `fk_don_hang_tai_khoan` (`MaTaiKhoan`),
  CONSTRAINT `fk_don_hang_tai_khoan` FOREIGN KEY (`MaTaiKhoan`) REFERENCES `tai_khoan` (`MaTaiKhoan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chi_tiet_don_hang` (
  `MaCTDonHang` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `MaBienThe` int(11) NOT NULL,
  `TenSanPhamChupLai` varchar(180) NOT NULL,
  `MauChupLai` varchar(60) NOT NULL,
  `KichCoChupLai` varchar(30) NOT NULL,
  `SoLuong` int(11) NOT NULL,
  `DonGia` decimal(18,0) NOT NULL,
  PRIMARY KEY (`MaCTDonHang`),
  KEY `fk_ct_don_hang_don_hang` (`MaDonHang`),
  KEY `fk_ct_don_hang_bien_the` (`MaBienThe`),
  CONSTRAINT `fk_ct_don_hang_don_hang` FOREIGN KEY (`MaDonHang`) REFERENCES `don_hang` (`MaDonHang`),
  CONSTRAINT `fk_ct_don_hang_bien_the` FOREIGN KEY (`MaBienThe`) REFERENCES `bien_the_san_pham` (`MaBienThe`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lich_su_don_hang` (
  `MaLichSu` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `TrangThaiCu` varchar(30) DEFAULT NULL,
  `TrangThaiMoi` varchar(30) NOT NULL,
  `MaNguoiThucHien` int(11) DEFAULT NULL,
  `GhiChu` varchar(500) DEFAULT NULL,
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaLichSu`),
  KEY `fk_lich_su_don_hang_don_hang` (`MaDonHang`),
  KEY `fk_lich_su_don_hang_nguoi_thuc_hien` (`MaNguoiThucHien`),
  CONSTRAINT `fk_lich_su_don_hang_don_hang` FOREIGN KEY (`MaDonHang`) REFERENCES `don_hang` (`MaDonHang`),
  CONSTRAINT `fk_lich_su_don_hang_nguoi_thuc_hien` FOREIGN KEY (`MaNguoiThucHien`) REFERENCES `tai_khoan` (`MaTaiKhoan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `yeu_cau_huy_don` (
  `MaYeuCauHuy` int(11) NOT NULL AUTO_INCREMENT,
  `MaDonHang` int(11) NOT NULL,
  `MaTaiKhoan` int(11) NOT NULL,
  `LyDo` varchar(500) NOT NULL,
  `TrangThai` varchar(30) NOT NULL DEFAULT 'CHO_XU_LY',
  `MaNguoiXuLy` int(11) DEFAULT NULL,
  `GhiChuXuLy` varchar(500) DEFAULT NULL,
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaYeuCauHuy`),
  KEY `fk_yeu_cau_huy_don_hang` (`MaDonHang`),
  KEY `fk_yeu_cau_huy_tai_khoan` (`MaTaiKhoan`),
  KEY `fk_yeu_cau_huy_nguoi_xu_ly` (`MaNguoiXuLy`),
  CONSTRAINT `fk_yeu_cau_huy_don_hang` FOREIGN KEY (`MaDonHang`) REFERENCES `don_hang` (`MaDonHang`),
  CONSTRAINT `fk_yeu_cau_huy_tai_khoan` FOREIGN KEY (`MaTaiKhoan`) REFERENCES `tai_khoan` (`MaTaiKhoan`),
  CONSTRAINT `fk_yeu_cau_huy_nguoi_xu_ly` FOREIGN KEY (`MaNguoiXuLy`) REFERENCES `tai_khoan` (`MaTaiKhoan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dieu_chinh_so_luong` (
  `MaDieuChinh` int(11) NOT NULL AUTO_INCREMENT,
  `MaBienThe` int(11) NOT NULL,
  `SoLuongTruoc` int(11) NOT NULL,
  `SoLuongSau` int(11) NOT NULL,
  `LyDo` varchar(255) NOT NULL,
  `MaNguoiThucHien` int(11) DEFAULT NULL,
  `NgayTao` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`MaDieuChinh`),
  KEY `fk_dieu_chinh_bien_the` (`MaBienThe`),
  KEY `fk_dieu_chinh_nguoi_thuc_hien` (`MaNguoiThucHien`),
  CONSTRAINT `fk_dieu_chinh_bien_the` FOREIGN KEY (`MaBienThe`) REFERENCES `bien_the_san_pham` (`MaBienThe`),
  CONSTRAINT `fk_dieu_chinh_nguoi_thuc_hien` FOREIGN KEY (`MaNguoiThucHien`) REFERENCES `tai_khoan` (`MaTaiKhoan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
