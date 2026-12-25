import { useState } from 'react';
import { loginAccount } from '@admin/services/adminApi';
import { isAdminUser, roleDisplayName } from '@admin/utils/adminAuth';
import '@admin/assets/styles/admin-login.css';

export default function AdminLoginPage({ onAuthSuccess, notice = '' }) {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await loginAccount({ TaiKhoan: account, MatKhau: password });
      if (!isAdminUser(result.data.user)) {
        setError(`Tài khoản ${roleDisplayName(result.data.user)} không có quyền truy cập trang quản trị.`);
        return;
      }
      onAuthSuccess(result.data);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <div className="admin-login-brand">CLOTHES <span>ADMIN</span></div>
        <h1 id="admin-login-title">Đăng nhập quản trị</h1>
        <p>Đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên.</p>
        {notice && <div className="admin-login-notice" role="status">{notice}</div>}
        {error && <div className="admin-login-error" role="alert">{error}</div>}
        <form onSubmit={handleSubmit}>
          <label htmlFor="admin-login-account">Tên đăng nhập hoặc email</label>
          <input
            id="admin-login-account"
            autoComplete="username"
            required
            value={account}
            onChange={event => setAccount(event.target.value)}
          />
          <label htmlFor="admin-login-password">Mật khẩu</label>
          <input
            id="admin-login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={event => setPassword(event.target.value)}
          />
          <button type="submit" disabled={busy}>
            {busy ? 'ĐANG ĐĂNG NHẬP…' : 'ĐĂNG NHẬP'}
          </button>
        </form>
      </section>
    </main>
  );
}
