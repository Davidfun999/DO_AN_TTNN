import { useState } from 'react';
import StoreHeader from '@/components/common/StoreHeader';
import { changeUserPassword, loginAccount, registerAccount, updateCurrentUser } from '@/services/api';
import { isAdminUser, roleDisplayName } from '@/utils/authz';
import '@/assets/styles/storefront.css';

export default function AuthPage({
  page = 'login',
  currentUser,
  token,
  cartCount = 0,
  onNavigatePage,
  onAuthSuccess,
  onUserUpdate,
  onLogout,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [remember, setRemember] = useState(true);
  const [accountTab, setAccountTab] = useState('profile');

  const [loginForm, setLoginForm] = useState({ TaiKhoan: '', MatKhau: '' });
  const [registerForm, setRegisterForm] = useState({
    TenDangNhap: '',
    HoTen: '',
    Email: '',
    SoDienThoai: '',
    MatKhau: '',
    XacNhanMatKhau: '',
  });
  const [profileForm, setProfileForm] = useState({
    HoTen: currentUser?.HoTen || '',
    SoDienThoai: currentUser?.SoDienThoai || '',
  });
  const [passwordForm, setPasswordForm] = useState({
    MatKhauCu: '',
    MatKhauMoi: '',
    XacNhanMatKhauMoi: '',
  });

  function clearFeedback() {
    setError('');
    setFieldErrors({});
    setNotice('');
  }

  async function handleLogin(event) {
    event.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const result = await loginAccount(loginForm);
      onAuthSuccess(result.data, remember);
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    clearFeedback();
    if (registerForm.MatKhau !== registerForm.XacNhanMatKhau) {
      setError('Mật khẩu xác nhận không khớp.');
      setFieldErrors({ XacNhanMatKhau: 'Mật khẩu xác nhận không khớp' });
      return;
    }
    setBusy(true);
    try {
      const payload = {
        TenDangNhap: registerForm.TenDangNhap.trim(),
        HoTen: registerForm.HoTen.trim(),
        Email: registerForm.Email.trim(),
        MatKhau: registerForm.MatKhau,
        ...(registerForm.SoDienThoai.trim() ? { SoDienThoai: registerForm.SoDienThoai.trim() } : {}),
      };
      const result = await registerAccount(payload);
      onAuthSuccess(result.data, true);
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleProfile(event) {
    event.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const result = await updateCurrentUser({
        HoTen: profileForm.HoTen.trim(),
        SoDienThoai: profileForm.SoDienThoai.trim() || null,
      }, token);
      onUserUpdate(result.data);
      setNotice('Đã cập nhật thông tin tài khoản.');
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handlePassword(event) {
    event.preventDefault();
    clearFeedback();
    if (passwordForm.MatKhauMoi !== passwordForm.XacNhanMatKhauMoi) {
      setError('Mật khẩu mới xác nhận không khớp.');
      setFieldErrors({ XacNhanMatKhauMoi: 'Mật khẩu mới xác nhận không khớp' });
      return;
    }
    setBusy(true);
    try {
      await changeUserPassword({
        MatKhauCu: passwordForm.MatKhauCu,
        MatKhauMoi: passwordForm.MatKhauMoi,
      }, token);
      setPasswordForm({ MatKhauCu: '', MatKhauMoi: '', XacNhanMatKhauMoi: '' });
      setNotice('Đã đổi mật khẩu thành công.');
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  const adminAllowed = isAdminUser(currentUser);

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount} />

      <main className="ivy-auth-main">
        <div className="ivy-container">
          {!currentUser && page === 'login' && (
            <div className="ivy-auth-split">
              <section className="ivy-auth-col">
                <h1>Bạn đã có tài khoản CLOTHES</h1>
                <p className="ivy-auth-desc">
                  Nếu bạn đã có tài khoản, hãy đăng nhập để tích lũy điểm thành viên và nhận được những ưu đãi tốt hơn!
                </p>

                {error && <div className="alert alert-danger text-start" role="alert">{error}</div>}

                <form className="ivy-auth-form" onSubmit={handleLogin}>
                  <fieldset disabled={busy}>
                    <div className="ivy-field">
                      <input
                        id="ivy-login-account"
                        aria-label="Tên đăng nhập hoặc Email"
                        className={`ivy-input ${fieldErrors.TaiKhoan ? 'is-invalid' : ''}`}
                        placeholder="Tên đăng nhập / Email"
                        required
                        autoComplete="username"
                        value={loginForm.TaiKhoan}
                        onChange={e => setLoginForm(prev => ({ ...prev, TaiKhoan: e.target.value }))}
                      />
                      {fieldErrors.TaiKhoan && <div className="invalid-feedback text-start">{fieldErrors.TaiKhoan}</div>}
                    </div>

                    <div className="ivy-field">
                      <input
                        id="ivy-login-password"
                        type="password"
                        aria-label="Mật khẩu"
                        className={`ivy-input ${fieldErrors.MatKhau ? 'is-invalid' : ''}`}
                        placeholder="Mật khẩu"
                        required
                        autoComplete="current-password"
                        value={loginForm.MatKhau}
                        onChange={e => setLoginForm(prev => ({ ...prev, MatKhau: e.target.value }))}
                      />
                      {fieldErrors.MatKhau && <div className="invalid-feedback text-start">{fieldErrors.MatKhau}</div>}
                    </div>

                    <div className="ivy-auth-row">
                      <label className="ivy-checkbox">
                        <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
                        <span>Ghi nhớ đăng nhập</span>
                      </label>
                      <button type="button" className="ivy-text-link" onClick={() => setNotice('Liên hệ quản trị viên hoặc dùng tài khoản đã đăng ký.')}>
                        Quên mật khẩu?
                      </button>
                    </div>

                    {notice && <div className="alert alert-info text-start py-2 small" role="status">{notice}</div>}

                    <button type="submit" className="ivy-btn-dark w-100" disabled={busy}>
                      {busy ? 'ĐANG ĐĂNG NHẬP…' : 'ĐĂNG NHẬP'}
                    </button>
                  </fieldset>
                </form>
              </section>

              <div className="ivy-auth-divider" aria-hidden="true" />

              <section className="ivy-auth-col">
                <h2>Khách hàng mới của CLOTHES moda</h2>
                <p className="ivy-auth-desc">
                  Nếu bạn chưa có tài khoản trên clothes.vn, hãy sử dụng tùy chọn này để truy cập biểu mẫu đăng ký.
                  Bằng cách cung cấp cho CLOTHES moda thông tin chi tiết của bạn, quá trình mua hàng sẽ là một trải nghiệm thú vị và nhanh chóng hơn!
                </p>
                <div className="ivy-auth-cta-wrap">
                  <button
                    type="button"
                    className="ivy-btn-dark w-100"
                    onClick={() => { clearFeedback(); onNavigatePage('register'); }}
                  >
                    ĐĂNG KÝ
                  </button>
                </div>
              </section>
            </div>
          )}

          {!currentUser && page === 'register' && (
            <div className="ivy-register-wrap">
              <h1>Đăng ký tài khoản CLOTHES</h1>
              <p className="ivy-auth-desc">
                Tạo tài khoản thành viên để theo dõi đơn hàng, lưu địa chỉ giao hàng và mua sắm thuận tiện hơn.
              </p>

              {error && <div className="alert alert-danger text-start" role="alert">{error}</div>}

              <form className="ivy-auth-form ivy-register-form" onSubmit={handleRegister}>
                <fieldset disabled={busy}>
                  <div className="ivy-register-grid">
                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-username">Tên đăng nhập *</label>
                      <input
                        id="ivy-reg-username"
                        className={`ivy-input ${fieldErrors.TenDangNhap ? 'is-invalid' : ''}`}
                        placeholder="vd: khachhang01"
                        required
                        minLength={3}
                        maxLength={60}
                        autoComplete="username"
                        value={registerForm.TenDangNhap}
                        onChange={e => setRegisterForm(prev => ({ ...prev, TenDangNhap: e.target.value }))}
                      />
                      {fieldErrors.TenDangNhap && <div className="invalid-feedback text-start">{fieldErrors.TenDangNhap}</div>}
                    </div>

                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-fullname">Họ và tên *</label>
                      <input
                        id="ivy-reg-fullname"
                        className={`ivy-input ${fieldErrors.HoTen ? 'is-invalid' : ''}`}
                        placeholder="Nguyễn Văn A"
                        required
                        maxLength={120}
                        autoComplete="name"
                        value={registerForm.HoTen}
                        onChange={e => setRegisterForm(prev => ({ ...prev, HoTen: e.target.value }))}
                      />
                      {fieldErrors.HoTen && <div className="invalid-feedback text-start">{fieldErrors.HoTen}</div>}
                    </div>

                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-email">Email *</label>
                      <input
                        id="ivy-reg-email"
                        type="email"
                        className={`ivy-input ${fieldErrors.Email ? 'is-invalid' : ''}`}
                        placeholder="email@domain.com"
                        required
                        maxLength={150}
                        autoComplete="email"
                        value={registerForm.Email}
                        onChange={e => setRegisterForm(prev => ({ ...prev, Email: e.target.value }))}
                      />
                      {fieldErrors.Email && <div className="invalid-feedback text-start">{fieldErrors.Email}</div>}
                    </div>

                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-phone">Số điện thoại</label>
                      <input
                        id="ivy-reg-phone"
                        className={`ivy-input ${fieldErrors.SoDienThoai ? 'is-invalid' : ''}`}
                        placeholder="0901234567"
                        maxLength={20}
                        autoComplete="tel"
                        value={registerForm.SoDienThoai}
                        onChange={e => setRegisterForm(prev => ({ ...prev, SoDienThoai: e.target.value }))}
                      />
                      {fieldErrors.SoDienThoai && <div className="invalid-feedback text-start">{fieldErrors.SoDienThoai}</div>}
                    </div>

                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-password">Mật khẩu *</label>
                      <input
                        id="ivy-reg-password"
                        type="password"
                        className={`ivy-input ${fieldErrors.MatKhau ? 'is-invalid' : ''}`}
                        placeholder="Tối thiểu 6 ký tự"
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        value={registerForm.MatKhau}
                        onChange={e => setRegisterForm(prev => ({ ...prev, MatKhau: e.target.value }))}
                      />
                      {fieldErrors.MatKhau && <div className="invalid-feedback text-start">{fieldErrors.MatKhau}</div>}
                    </div>

                    <div className="ivy-field">
                      <label htmlFor="ivy-reg-confirm">Nhập lại mật khẩu *</label>
                      <input
                        id="ivy-reg-confirm"
                        type="password"
                        className={`ivy-input ${fieldErrors.XacNhanMatKhau ? 'is-invalid' : ''}`}
                        placeholder="Nhập lại mật khẩu"
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        value={registerForm.XacNhanMatKhau}
                        onChange={e => setRegisterForm(prev => ({ ...prev, XacNhanMatKhau: e.target.value }))}
                      />
                      {fieldErrors.XacNhanMatKhau && <div className="invalid-feedback text-start">{fieldErrors.XacNhanMatKhau}</div>}
                    </div>
                  </div>

                  <button type="submit" className="ivy-btn-dark w-100 mt-3" disabled={busy}>
                    {busy ? 'ĐANG TẠO TÀI KHOẢN…' : 'ĐĂNG KÝ'}
                  </button>

                  <div className="mt-3 text-center">
                    <button
                      type="button"
                      className="ivy-text-link"
                      onClick={() => { clearFeedback(); onNavigatePage('login'); }}
                    >
                      Đã có tài khoản? Quay lại đăng nhập
                    </button>
                  </div>
                </fieldset>
              </form>
            </div>
          )}

          {currentUser && (
            <div className="ivy-account-layout">
              <aside className="ivy-account-sidebar">
                <div className="ivy-account-head">
                  <span className="ivy-account-avatar">{(currentUser.HoTen || currentUser.TenDangNhap || 'U').trim().charAt(0).toUpperCase()}</span>
                  <div>
                    <strong>{currentUser.HoTen}</strong>
                    <small>{roleDisplayName(currentUser)}</small>
                  </div>
                </div>
                <nav className="ivy-account-nav">
                  <button type="button" className={accountTab === 'profile' ? 'active' : ''} onClick={() => { clearFeedback(); setAccountTab('profile'); }}>
                    <i className="bi bi-person me-2" />Thông tin tài khoản
                  </button>
                  <button type="button" className={accountTab === 'password' ? 'active' : ''} onClick={() => { clearFeedback(); setAccountTab('password'); }}>
                    <i className="bi bi-key me-2" />Đổi mật khẩu
                  </button>
                  <button type="button" onClick={() => onNavigatePage('orders')}>
                    <i className="bi bi-receipt me-2" />Đơn hàng của tôi
                  </button>
                  {adminAllowed && (
                    <button type="button" className="ivy-account-admin-btn" onClick={() => onNavigatePage('admin')}>
                      <i className="bi bi-shield-lock me-2" />Vào trang Quản trị
                    </button>
                  )}
                  <button type="button" className="text-danger" onClick={onLogout}>
                    <i className="bi bi-box-arrow-right me-2" />Đăng xuất
                  </button>
                </nav>
              </aside>

              <section className="ivy-account-content">
                <h2>{accountTab === 'profile' ? 'Thông tin tài khoản' : 'Đổi mật khẩu'}</h2>
                {notice && <div className="alert alert-success" role="status">{notice}</div>}
                {error && <div className="alert alert-danger" role="alert">{error}</div>}

                {accountTab === 'profile' ? (
                  <form className="ivy-auth-form" onSubmit={handleProfile}>
                    <fieldset disabled={busy}>
                      <div className="ivy-account-meta">
                        <div><span>Tên đăng nhập:</span> <strong>{currentUser.TenDangNhap}</strong></div>
                        <div><span>Email:</span> <strong>{currentUser.Email}</strong></div>
                        <div><span>Vai trò:</span> <strong>{roleDisplayName(currentUser)}</strong></div>
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="acc-fullname">Họ và tên</label>
                        <input
                          id="acc-fullname"
                          className={`ivy-input ${fieldErrors.HoTen ? 'is-invalid' : ''}`}
                          required
                          maxLength={120}
                          value={profileForm.HoTen}
                          onChange={e => setProfileForm(prev => ({ ...prev, HoTen: e.target.value }))}
                        />
                        {fieldErrors.HoTen && <div className="invalid-feedback">{fieldErrors.HoTen}</div>}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="acc-phone">Số điện thoại</label>
                        <input
                          id="acc-phone"
                          className={`ivy-input ${fieldErrors.SoDienThoai ? 'is-invalid' : ''}`}
                          maxLength={20}
                          value={profileForm.SoDienThoai}
                          onChange={e => setProfileForm(prev => ({ ...prev, SoDienThoai: e.target.value }))}
                        />
                        {fieldErrors.SoDienThoai && <div className="invalid-feedback">{fieldErrors.SoDienThoai}</div>}
                      </div>
                      <button type="submit" className="ivy-btn-dark" disabled={busy}>
                        {busy ? 'ĐANG LƯU…' : 'CẬP NHẬT THÔNG TIN'}
                      </button>
                    </fieldset>
                  </form>
                ) : (
                  <form className="ivy-auth-form" onSubmit={handlePassword}>
                    <fieldset disabled={busy}>
                      <div className="ivy-field">
                        <label htmlFor="acc-old-pw">Mật khẩu hiện tại</label>
                        <input
                          id="acc-old-pw"
                          type="password"
                          className={`ivy-input ${fieldErrors.MatKhauCu ? 'is-invalid' : ''}`}
                          required
                          value={passwordForm.MatKhauCu}
                          onChange={e => setPasswordForm(prev => ({ ...prev, MatKhauCu: e.target.value }))}
                        />
                        {fieldErrors.MatKhauCu && <div className="invalid-feedback">{fieldErrors.MatKhauCu}</div>}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="acc-new-pw">Mật khẩu mới</label>
                        <input
                          id="acc-new-pw"
                          type="password"
                          className={`ivy-input ${fieldErrors.MatKhauMoi ? 'is-invalid' : ''}`}
                          required
                          minLength={6}
                          maxLength={128}
                          value={passwordForm.MatKhauMoi}
                          onChange={e => setPasswordForm(prev => ({ ...prev, MatKhauMoi: e.target.value }))}
                        />
                        {fieldErrors.MatKhauMoi && <div className="invalid-feedback">{fieldErrors.MatKhauMoi}</div>}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="acc-confirm-pw">Xác nhận mật khẩu mới</label>
                        <input
                          id="acc-confirm-pw"
                          type="password"
                          className={`ivy-input ${fieldErrors.XacNhanMatKhauMoi ? 'is-invalid' : ''}`}
                          required
                          minLength={6}
                          maxLength={128}
                          value={passwordForm.XacNhanMatKhauMoi}
                          onChange={e => setPasswordForm(prev => ({ ...prev, XacNhanMatKhauMoi: e.target.value }))}
                        />
                        {fieldErrors.XacNhanMatKhauMoi && <div className="invalid-feedback">{fieldErrors.XacNhanMatKhauMoi}</div>}
                      </div>
                      <button type="submit" className="ivy-btn-dark" disabled={busy}>
                        {busy ? 'ĐANG CẬP NHẬT…' : 'ĐỔI MẬT KHẨU'}
                      </button>
                    </fieldset>
                  </form>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
