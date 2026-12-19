-- Migration: Add GHN (Giao Hang Nhanh) shipping & address mapping columns
-- Safe to run once on MariaDB/MySQL 10.x / 8.x

ALTER TABLE dia_chi
  ADD COLUMN MaTinhGHN INT NULL AFTER TinhThanh,
  ADD COLUMN MaQuanHuyenGHN INT NULL AFTER QuanHuyen,
  ADD COLUMN MaPhuongXaGHN VARCHAR(30) NULL AFTER PhuongXa;

ALTER TABLE don_hang
  ADD COLUMN MaTinhGHN INT NULL AFTER DiaChiGiaoHang,
  ADD COLUMN MaQuanHuyenGHN INT NULL AFTER MaTinhGHN,
  ADD COLUMN MaPhuongXaGHN VARCHAR(30) NULL AFTER MaQuanHuyenGHN,
  ADD COLUMN DichVuGHN INT NULL AFTER MaVanDon,
  ADD COLUMN TrangThaiGHN VARCHAR(50) NULL AFTER DichVuGHN,
  ADD COLUMN ThoiGianGiaoDuKien DATETIME NULL AFTER TrangThaiGHN;
