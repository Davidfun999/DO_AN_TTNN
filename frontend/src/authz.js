export const ROLES = {
  ADMIN: 'ADMIN',
  STAFF: 'NHAN_VIEN',
  CUSTOMER: 'KHACH_HANG',
};

export function userRoleCode(user) {
  return user?.VaiTro?.TenMa || null;
}

export function isAdminUser(user) {
  const role = userRoleCode(user);
  return role === ROLES.ADMIN || role === ROLES.STAFF;
}

export function isStrictAdmin(user) {
  return userRoleCode(user) === ROLES.ADMIN;
}

export function isStaffUser(user) {
  return userRoleCode(user) === ROLES.STAFF;
}

export function roleDisplayName(user) {
  if (!user) return 'Khách vãng lai';
  return user.VaiTro?.TenVaiTro || (isAdminUser(user) ? 'Quản trị viên' : 'Khách hàng');
}

export function canAccessPage(page, user) {
  if (page === 'home' || page === 'shop' || page === 'cart') {
    return { allowed: true };
  }
  if (page === 'orders' || page === 'account' || page === 'checkout') {
    if (!user) return { allowed: false, reason: 'AUTH_REQUIRED', message: 'Vui lòng đăng nhập để truy cập trang này.' };
    return { allowed: true };
  }
  if (page === 'admin') {
    if (!user) return { allowed: false, reason: 'AUTH_REQUIRED', message: 'Vui lòng đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên để vào trang quản trị.' };
    if (!isAdminUser(user)) return { allowed: false, reason: 'FORBIDDEN', message: 'Tài khoản Khách hàng không có quyền truy cập khu vực Quản trị.' };
    return { allowed: true };
  }
  return { allowed: true };
}
