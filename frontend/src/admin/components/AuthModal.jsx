import { useState } from 'react';
import Modal from '@admin/components/Modal';
import { changeUserPassword, loginAccount, registerAccount, updateCurrentUser } from '@admin/services/adminApi';

export default function AuthModal({ mode = 'login', user, token, onClose, onAuthSuccess, onUserUpdate, onLogout }) {
  const [tab, setTab] = useState(user ? 'profile' : mode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState('');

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
    HoTen: user?.HoTen || '',
    SoDienThoai: user?.SoDienThoai || '',
  });
  const [passwordForm, setPasswordForm] = useState({
    MatKhauCu: '',
    MatKhauMoi: '',
    XacNhanMatKhauMoi: '',
  });

  function switchTab(next) {
    setTab(next);
    setError('');
    setFieldErrors({});
    setNotice('');
  }

  async function handleLogin(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setBusy(true);
    try {
      const result = await loginAccount(loginForm);
      onAuthSuccess(result.data);
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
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
      onAuthSuccess(result.data);
    } catch (failure) {
      setError(failure.message);
      setFieldErrors(failure.errors || {});
    } finally {
      setBusy(false);
    }
  }

  async function handleProfile(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setNotice('');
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
    setError('');
    setFieldErrors({});
    setNotice('');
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

  const title = user
    ? 'Tài khoản của bạn'
    : tab === 'login' ? 'Đăng nhập tài khoản' : 'Đăng ký tài khoản';

  return (
    <Modal title={title} busy={busy} onClose={onClose}>
      <div className="modal-body-custom">
        <div className="btn-group w-100 mb-3" role="tablist">
          {!user ? (
            <>
              <button type="button" className={`btn btn-sm ${tab === 'login' ? 'btn-primary' : 'btn-outline-secondary'}`} disabled={busy} onClick={() => switchTab('login')}>
                Đăng nhập
              </button>
              <button type="button" className={`btn btn-sm ${tab === 'register' ? 'btn-primary' : 'btn-outline-secondary'}`} disabled={busy} onClick={() => switchTab('register')}>
                Đăng ký
              </button>
            </>
          ) : (
            <>
              <button type="button" className={`btn btn-sm ${tab === 'profile' ? 'btn-primary' : 'btn-outline-secondary'}`} disabled={busy} onClick={() => switchTab('profile')}>
                Thông tin cá nhân
              </button>
              <button type="button" className={`btn btn-sm ${tab === 'password' ? 'btn-primary' : 'btn-outline-secondary'}`} disabled={busy} onClick={() => switchTab('password')}>
                Đổi mật khẩu
              </button>
            </>
          )}
        </div>

        {notice && <div className="alert alert-success" role="status">{notice}</div>}
        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        {!user && tab === 'login' && (
          <form id="auth-login-form" onSubmit={handleLogin}>
            <fieldset disabled={busy}>
              <div className="mb-3">
                <label htmlFor="login-account" className="form-label">Tên đăng nhập hoặc Email</label>
                <input
                  id="login-account"
                  className={`form-control ${fieldErrors.TaiKhoan ? 'is-invalid' : ''}`}
                  required
                  autoComplete="username"
                  placeholder="vd: khachhang01 hoặc email@domain.com"
                  value={loginForm.TaiKhoan}
                  onChange={e => setLoginForm(prev => ({ ...prev, TaiKhoan: e.target.value }))}
                />
                {fieldErrors.TaiKhoan && <div className="invalid-feedback">{fieldErrors.TaiKhoan}</div>}
              </div>
              <div className="mb-2">
                <label htmlFor="login-password" className="form-label">Mật khẩu</label>
                <input
                  id="login-password"
                  type="password"
                  className={`form-control ${fieldErrors.MatKhau ? 'is-invalid' : ''}`}
                  required
                  autoComplete="current-password"
                  value={loginForm.MatKhau}
                  onChange={e => setLoginForm(prev => ({ ...prev, MatKhau: e.target.value }))}
                />
                {fieldErrors.MatKhau && <div className="invalid-feedback">{fieldErrors.MatKhau}</div>}
              </div>
            </fieldset>
          </form>
        )}

        {!user && tab === 'register' && (
          <form id="auth-register-form" onSubmit={handleRegister}>
            <fieldset disabled={busy}>
              <div className="mb-3">
                <label htmlFor="reg-username" className="form-label">Tên đăng nhập</label>
                <input
                  id="reg-username"
                  className={`form-control ${fieldErrors.TenDangNhap ? 'is-invalid' : ''}`}
                  required
                  minLength={3}
                  maxLength={60}
                  autoComplete="username"
                  placeholder="3–60 ký tự (chữ, số, . _ -)"
                  value={registerForm.TenDangNhap}
                  onChange={e => setRegisterForm(prev => ({ ...prev, TenDangNhap: e.target.value }))}
                />
                {fieldErrors.TenDangNhap && <div className="invalid-feedback">{fieldErrors.TenDangNhap}</div>}
              </div>
              <div className="mb-3">
                <label htmlFor="reg-fullname" className="form-label">Họ và tên</label>
                <input
                  id="reg-fullname"
                  className={`form-control ${fieldErrors.HoTen ? 'is-invalid' : ''}`}
                  required
                  maxLength={120}
                  autoComplete="name"
                  value={registerForm.HoTen}
                  onChange={e => setRegisterForm(prev => ({ ...prev, HoTen: e.target.value }))}
                />
                {fieldErrors.HoTen && <div className="invalid-feedback">{fieldErrors.HoTen}</div>}
              </div>
              <div className="mb-3">
                <label htmlFor="reg-email" className="form-label">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  className={`form-control ${fieldErrors.Email ? 'is-invalid' : ''}`}
                  required
                  maxLength={150}
                  autoComplete="email"
                  value={registerForm.Email}
                  onChange={e => setRegisterForm(prev => ({ ...prev, Email: e.target.value }))}
                />
                {fieldErrors.Email && <div className="invalid-feedback">{fieldErrors.Email}</div>}
              </div>
              <div className="mb-3">
                <label htmlFor="reg-phone" className="form-label">Số điện thoại (không bắt buộc)</label>
                <input
                  id="reg-phone"
                  className={`form-control ${fieldErrors.SoDienThoai ? 'is-invalid' : ''}`}
                  maxLength={20}
                  autoComplete="tel"
                  value={registerForm.SoDienThoai}
                  onChange={e => setRegisterForm(prev => ({ ...prev, SoDienThoai: e.target.value }))}
                />
                {fieldErrors.SoDienThoai && <div className="invalid-feedback">{fieldErrors.SoDienThoai}</div>}
              </div>
              <div className="mb-3">
                <label htmlFor="reg-password" className="form-label">Mật khẩu</label>
                <input
                  id="reg-password"
                  type="password"
                  className={`form-control ${fieldErrors.MatKhau ? 'is-invalid' : ''}`}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={registerForm.MatKhau}
                  onChange={e => setRegisterForm(prev => ({ ...prev, MatKhau: e.target.value }))}
                />
                {fieldErrors.MatKhau && <div className="invalid-feedback">{fieldErrors.MatKhau}</div>}
              </div>
              <div className="mb-2">
                <label htmlFor="reg-password-confirm" className="form-label">Nhập lại mật khẩu</label>
                <input
                  id="reg-password-confirm"
                  type="password"
                  className={`form-control ${fieldErrors.XacNhanMatKhau ? 'is-invalid' : ''}`}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={registerForm.XacNhanMatKhau}
                  onChange={e => setRegisterForm(prev => ({ ...prev, XacNhanMatKhau: e.target.value }))}
                />
                {fieldErrors.XacNhanMatKhau && <div className="invalid-feedback">{fieldErrors.XacNhanMatKhau}</div>}
              </div>
            </fieldset>
          </form>
        )}

        {user && tab === 'profile' && (
          <form id="auth-profile-form" onSubmit={handleProfile}>
            <fieldset disabled={busy}>
              <div className="mb-2 text-muted small">
                <div><strong>Tên đăng nhập:</strong> {user.TenDangNhap}</div>
                <div><strong>Email:</strong> {user.Email}</div>
                <div><strong>Vai trò:</strong> {user.VaiTro?.TenVaiTro || 'Khách hàng'}</div>
              </div>
              <div className="mb-3 mt-3">
                <label htmlFor="profile-fullname" className="form-label">Họ và tên</label>
                <input
                  id="profile-fullname"
                  className={`form-control ${fieldErrors.HoTen ? 'is-invalid' : ''}`}
                  required
                  maxLength={120}
                  value={profileForm.HoTen}
                  onChange={e => setProfileForm(prev => ({ ...prev, HoTen: e.target.value }))}
                />
                {fieldErrors.HoTen && <div className="invalid-feedback">{fieldErrors.HoTen}</div>}
              </div>
              <div className="mb-2">
                <label htmlFor="profile-phone" className="form-label">Số điện thoại</label>
                <input
                  id="profile-phone"
                  className={`form-control ${fieldErrors.SoDienThoai ? 'is-invalid' : ''}`}
                  maxLength={20}
                  value={profileForm.SoDienThoai}
                  onChange={e => setProfileForm(prev => ({ ...prev, SoDienThoai: e.target.value }))}
                />
                {fieldErrors.SoDienThoai && <div className="invalid-feedback">{fieldErrors.SoDienThoai}</div>}
              </div>
            </fieldset>
          </form>
        )}

        {user && tab === 'password' && (
          <form id="auth-password-form" onSubmit={handlePassword}>
            <fieldset disabled={busy}>
              <div className="mb-3">
                <label htmlFor="pw-old" className="form-label">Mật khẩu hiện tại</label>
                <input
                  id="pw-old"
                  type="password"
                  className={`form-control ${fieldErrors.MatKhauCu ? 'is-invalid' : ''}`}
                  required
                  autoComplete="current-password"
                  value={passwordForm.MatKhauCu}
                  onChange={e => setPasswordForm(prev => ({ ...prev, MatKhauCu: e.target.value }))}
                />
                {fieldErrors.MatKhauCu && <div className="invalid-feedback">{fieldErrors.MatKhauCu}</div>}
              </div>
              <div className="mb-3">
                <label htmlFor="pw-new" className="form-label">Mật khẩu mới</label>
                <input
                  id="pw-new"
                  type="password"
                  className={`form-control ${fieldErrors.MatKhauMoi ? 'is-invalid' : ''}`}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={passwordForm.MatKhauMoi}
                  onChange={e => setPasswordForm(prev => ({ ...prev, MatKhauMoi: e.target.value }))}
                />
                {fieldErrors.MatKhauMoi && <div className="invalid-feedback">{fieldErrors.MatKhauMoi}</div>}
              </div>
              <div className="mb-2">
                <label htmlFor="pw-confirm" className="form-label">Xác nhận mật khẩu mới</label>
                <input
                  id="pw-confirm"
                  type="password"
                  className={`form-control ${fieldErrors.XacNhanMatKhauMoi ? 'is-invalid' : ''}`}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={passwordForm.XacNhanMatKhauMoi}
                  onChange={e => setPasswordForm(prev => ({ ...prev, XacNhanMatKhauMoi: e.target.value }))}
                />
                {fieldErrors.XacNhanMatKhauMoi && <div className="invalid-feedback">{fieldErrors.XacNhanMatKhauMoi}</div>}
              </div>
            </fieldset>
          </form>
        )}
      </div>

      <div className="modal-footer-custom">
        {user && (
          <button type="button" className="btn btn-outline-danger me-auto" disabled={busy} onClick={onLogout}>
            Đăng xuất
          </button>
        )}
        <button type="button" className="btn btn-light" disabled={busy} onClick={onClose}>
          Đóng
        </button>
        {!user && tab === 'login' && (
          <button type="submit" form="auth-login-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        )}
        {!user && tab === 'register' && (
          <button type="submit" form="auth-register-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang đăng ký…' : 'Đăng ký'}
          </button>
        )}
        {user && tab === 'profile' && (
          <button type="submit" form="auth-profile-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu thông tin'}
          </button>
        )}
        {user && tab === 'password' && (
          <button type="submit" form="auth-password-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
          </button>
        )}
      </div>
    </Modal>
  );
}
