const CUSTOMER_TOKEN_KEY = 'clothes_customer_token';
const LEGACY_TOKEN_KEY = 'clothes_auth_token';

export function readCustomerToken() {
  if (typeof window === 'undefined') return '';
  return window.localStorage?.getItem(CUSTOMER_TOKEN_KEY)
    || window.sessionStorage?.getItem(CUSTOMER_TOKEN_KEY)
    || window.localStorage?.getItem(LEGACY_TOKEN_KEY)
    || window.sessionStorage?.getItem(LEGACY_TOKEN_KEY)
    || '';
}

export function writeCustomerToken(value, remember = true) {
  if (typeof window === 'undefined') return;
  window.localStorage?.removeItem(CUSTOMER_TOKEN_KEY);
  window.sessionStorage?.removeItem(CUSTOMER_TOKEN_KEY);
  window.localStorage?.removeItem(LEGACY_TOKEN_KEY);
  window.sessionStorage?.removeItem(LEGACY_TOKEN_KEY);
  if (value) {
    (remember ? window.localStorage : window.sessionStorage)?.setItem(CUSTOMER_TOKEN_KEY, value);
  }
}

export function roleDisplayName(user) {
  if (!user) return 'Khách';
  const code = (user?.VaiTro?.TenMa || '').toUpperCase();
  if (code === 'ADMIN') return 'Quản trị viên';
  if (code === 'NHAN_VIEN') return 'Nhân viên';
  if (code === 'KHACH_HANG') return 'Khách hàng';
  return user?.VaiTro?.TenVaiTro || 'Khách hàng';
}

export function canAccessCustomerPage(page, user) {
  if (['home', 'shop', 'product', 'cart', 'login', 'register'].includes(page)) {
    return { allowed: true };
  }
  if (!user) {
    return { allowed: false, reason: 'AUTH_REQUIRED', message: 'Vui lòng đăng nhập để sử dụng chức năng này.' };
  }
  return { allowed: true };
}
