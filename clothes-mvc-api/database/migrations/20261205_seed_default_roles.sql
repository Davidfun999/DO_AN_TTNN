-- Seed base roles required for account registration and role management.
INSERT IGNORE INTO `vai_tro` (`TenMa`, `TenVaiTro`) VALUES
  ('ADMIN', 'Quản trị viên'),
  ('NHAN_VIEN', 'Nhân viên'),
  ('KHACH_HANG', 'Khách hàng');
