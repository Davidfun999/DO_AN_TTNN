import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('React components render the updated forms and empty states', async t => {
  // Server-side component test only; it does not automate a browser or run effects.
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => vite.close());
  const { default: RecordForm } = await vite.ssrLoadModule('/src/components/admin/RecordForm.jsx');
  const { default: App, AdminPortal } = await vite.ssrLoadModule('/src/App.jsx');
  const { default: HomePage } = await vite.ssrLoadModule('/src/pages/storefront/HomePage.jsx');
  const { default: AuthPage } = await vite.ssrLoadModule('/src/pages/auth/AuthPage.jsx');
  const { default: AdminLoginPage } = await vite.ssrLoadModule('/src/pages/admin/AdminLoginPage.jsx');
  const { createVietQrDataUrl } = await vite.ssrLoadModule('/src/pages/storefront/OrdersPage.jsx');
  const { canAccessPage } = await vite.ssrLoadModule('/src/utils/authz.js');
  const lookups = {
    categories: [{ MaDanhMuc: 1, TenDanhMuc: 'Áo', MaDanhMucCha: null }],
    colors: [{ MaMau: 1, TenMau: 'Đen' }], sizes: [{ MaKichCo: 1, TenKichCo: 'M' }],
    images: [{ MaAnhSanPham: 5, DangSuDung: true, DuongDan: '/uploads/products/a.png', ThuTu: 0 }],
  };
  const renderForm = (resource, record = null, mode = '', extra = {}) => renderToStaticMarkup(React.createElement(RecordForm, { resource, record, mode, lookups, onUploadImage: async () => {}, ...extra }));
  await t.test('product creation offers multiple image files, autoComplete off and no try-on field', () => {
    const html = renderForm('products', null, '', { onGenerateCode: async () => 'AT-0001' });
    assert.match(html, /type="file"/);
    assert.match(html, /multiple=""/);
    assert.match(html, /id="field-MaHang"[^>]*autoComplete="off"/);
    assert.match(html, /Tạo mã/);
    assert.doesNotMatch(html, /name="HoTroThuDo"/);
    assert.doesNotMatch(renderForm('products', { MaSanPham: 1, TenSanPham: 'Áo', MaDanhMuc: 1, MaHang: 'AO' }), /type="file"|name="TrangThai"/);
  });
  await t.test('variant form offers inline upload, autoComplete off on SKU and read-only stock', () => {
    const html = renderForm('variants');
    assert.match(html, /Chọn ảnh có sẵn/);
    assert.match(html, /Tải ảnh mới/);
    assert.match(html, /id="field-SKU"[^>]*autoComplete="off"/);
    assert.match(html, /Tạo mã/);
    assert.match(html, /kể cả khi bạn hủy lưu biến thể/);
    assert.match(html, /\/uploads\/products\/a.png/);
    assert.doesNotMatch(html, /type="file"|name="SoLuongTon"|name="MaSanPham"/);
    const editing = renderForm('variants', { MaBienThe: 1, MaMau: 1, MaKichCo: 1, SKU: 'X', GiaBan: '0', SoLuongTon: 9, PhienBan: 0 });
    assert.doesNotMatch(editing, /id="field-MaAnhSanPham"|Ngưỡng cảnh báo tồn/);
    assert.match(renderForm('variants', { MaBienThe: 1, MaAnhSanPham: 5, PhienBan: 0 }, 'image'), /Tải ảnh mới/);
  });
  await t.test('image replacement shows explicit affected-variant confirmation', () => {
    const html = renderForm('images', { MaAnhSanPham: 5, DuongDan: '/uploads/products/a.png', SoBienTheSuDung: 3 }, 'file');
    assert.match(html, /xác nhận thay ảnh cho 3 biến thể/);
    assert.match(html, /type="checkbox"/);
    assert.doesNotMatch(html, /multiple=""|name="DuongDan"|name="MaMau"/);
  });
  await t.test('missing image choices explain how to continue', () => {
    const html = renderForm('variants', null, '', { lookups: { ...lookups, images: [] } });
    assert.match(html, /chưa có ảnh đang sử dụng/);
    assert.match(html, /Quản lý ảnh sản phẩm/);
    assert.match(html, /type="submit"[^>]*disabled/);
  });
  await t.test('homepage and auth page render editorial storefront and role-based access', async () => {
    const guestHtml = renderToStaticMarkup(React.createElement(App));
    assert.ok(guestHtml.includes('NEW ARRIVAL'));
    assert.ok(guestHtml.includes('TÌM KIẾM SẢN PHẨM'));
    assert.ok(!guestHtml.includes('QUẢN TRỊ'));

    const customer = { HoTen: 'Khách A', TenDangNhap: 'khacha', VaiTro: { TenMa: 'KHACH_HANG', TenVaiTro: 'Khách hàng' } };
    const admin = { HoTen: 'Quản trị', TenDangNhap: 'admin', VaiTro: { TenMa: 'ADMIN', TenVaiTro: 'Quản trị viên' } };
    const customerHtml = renderToStaticMarkup(React.createElement(HomePage, { currentUser: customer, onNavigatePage: () => {} }));
    assert.ok(!customerHtml.includes('QUẢN TRỊ'));

    const adminHtml = renderToStaticMarkup(React.createElement(HomePage, { currentUser: admin, onNavigatePage: () => {} }));
    assert.ok(adminHtml.includes('QUẢN TRỊ'));

    const loginHtml = renderToStaticMarkup(React.createElement(AuthPage, { page: 'login', currentUser: null, token: '', onNavigatePage: () => {}, onAuthSuccess: () => {}, onUserUpdate: () => {}, onLogout: () => {} }));
    assert.ok(loginHtml.includes('Bạn đã có tài khoản CLOTHES'));
    assert.ok(loginHtml.includes('Khách hàng mới của CLOTHES moda'));
    assert.ok(loginHtml.includes('ĐĂNG NHẬP'));
    assert.ok(loginHtml.includes('ĐĂNG KÝ'));

    const adminLoginHtml = renderToStaticMarkup(React.createElement(AdminLoginPage, { onAuthSuccess: () => {} }));
    assert.match(adminLoginHtml, /Đăng nhập quản trị/);
    assert.match(adminLoginHtml, /Tên đăng nhập hoặc email/);
    assert.doesNotMatch(adminLoginHtml, /Khách hàng mới|TÌM KIẾM SẢN PHẨM|ĐĂNG KÝ/);

    const qrDataUrl = await createVietQrDataUrl({
      configured: true,
      bankId: '970422',
      accountNumber: '0123456789',
      accountName: 'CLOTHES STORE',
    }, { SoDon: 'DH20261212-ABC123', TongThanhToan: '300000' });
    assert.match(qrDataUrl, /^data:image\/png;base64,/);
    assert.equal(qrDataUrl.includes('img.vietqr.io'), false);
    assert.equal(await createVietQrDataUrl({ configured: false }, { SoDon: 'DH1', TongThanhToan: '1' }), '');

    assert.equal(canAccessPage('admin', null).allowed, false);
    assert.equal(canAccessPage('admin', customer).reason, 'FORBIDDEN');
    assert.equal(canAccessPage('admin', admin).allowed, true);
    assert.equal(canAccessPage('orders', null).reason, 'AUTH_REQUIRED');
    assert.equal(canAccessPage('orders', customer).allowed, true);
  });
  await t.test('admin portal enforces strict separation between ADMIN and NHAN_VIEN', () => {
    const admin = { HoTen: 'Quản trị', TenDangNhap: 'admin', VaiTro: { TenMa: 'ADMIN', TenVaiTro: 'Quản trị viên' } };
    const staff = { HoTen: 'Nhân viên', TenDangNhap: 'nv1', VaiTro: { TenMa: 'NHAN_VIEN', TenVaiTro: 'Nhân viên' } };

    const adminHtml = renderToStaticMarkup(React.createElement(AdminPortal, { currentUser: admin, token: 't', onOpenAuth: () => {}, onLogout: () => {}, onBackHome: () => {} }));
    for (const label of ['Sản phẩm', 'Danh mục', 'Màu sắc', 'Kích cỡ', 'Biến thể', 'Ảnh sản phẩm', 'Duyệt đơn hàng', 'Nhân viên']) {
      assert.ok(adminHtml.includes(label), `Missing admin menu item: ${label}`);
    }

    const staffHtml = renderToStaticMarkup(React.createElement(AdminPortal, { currentUser: staff, token: 't', onOpenAuth: () => {}, onLogout: () => {}, onBackHome: () => {} }));
    assert.ok(staffHtml.includes('Duyệt đơn hàng'));
    assert.ok(!staffHtml.includes('QUẢN LÝ SẢN PHẨM'));
    assert.ok(!staffHtml.includes('Thêm nhân viên'));
  });
});

test('customer and admin Vite modes open only their intended portal', async () => {
  const renderMode = async mode => {
    const vite = await createServer({ mode, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
    try {
      const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
      return renderToStaticMarkup(React.createElement(App));
    } finally {
      await vite.close();
    }
  };

  const customerHtml = await renderMode('customer');
  assert.match(customerHtml, /NEW ARRIVAL/);
  assert.doesNotMatch(customerHtml, /Vui lòng đăng nhập bằng tài khoản Quản trị viên/);

  const adminHtml = await renderMode('admin');
  assert.match(adminHtml, /Đăng nhập quản trị/);
  assert.match(adminHtml, /Tên đăng nhập hoặc email/);
  assert.doesNotMatch(adminHtml, /Khách hàng mới|TÌM KIẾM SẢN PHẨM|ĐĂNG KÝ/);
  assert.doesNotMatch(adminHtml, /NEW ARRIVAL/);
});
