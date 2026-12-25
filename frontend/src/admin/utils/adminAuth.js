const ADMIN_TOKEN_KEY = 'clothes_admin_token';
const LEGACY_TOKEN_KEY = 'clothes_auth_token';

export const ADMIN_ROLES = new Set(['ADMIN', 'NHAN_VIEN']);

export function readAdminToken() {
  if (typeof window === 'undefined') return '';
  return window.localStorage?.getItem(ADMIN_TOKEN_KEY)
    || window.sessionStorage?.getItem(ADMIN_TOKEN_KEY)
    || window.localStorage?.getItem(LEGACY_TOKEN_KEY)
    || window.sessionStorage?.getItem(LEGACY_TOKEN_KEY)
    || '';
}

export function writeAdminToken(value, remember = true) {
  if (typeof window === 'undefined') return;
  window.localStorage?.removeItem(ADMIN_TOKEN_KEY);
  window.sessionStorage?.removeItem(ADMIN_TOKEN_KEY);
  window.localStorage?.removeItem(LEGACY_TOKEN_KEY);
  window.sessionStorage?.removeItem(LEGACY_TOKEN_KEY);
  if (value) {
    (remember ? window.localStorage : window.sessionStorage)?.setItem(ADMIN_TOKEN_KEY, value);
  }
}

export function roleCodeOf(user) {
  return (user?.VaiTro?.TenMa || '').toUpperCase();
}

export function isAdminUser(user) {
  return ADMIN_ROLES.has(roleCodeOf(user));
}

export function isStrictAdmin(user) {
  return roleCodeOf(user) === 'ADMIN';
}

export function isStaffUser(user) {
  return roleCodeOf(user) === 'NHAN_VIEN';
}

export function roleDisplayName(user) {
  if (!user) return 'Khách';
  const code = roleCodeOf(user);
  if (code === 'ADMIN') return 'Quản trị viên';
  if (code === 'NHAN_VIEN') return 'Nhân viên';
  if (code === 'KHACH_HANG') return 'Khách hàng';
  return user?.VaiTro?.TenVaiTro || 'Nhân sự';
}
