import { useEffect, useState } from 'react';
import { createStaffAccount, listStaffAccounts, updateStaffStatus } from '@admin/services/adminApi';
import Modal from '@admin/components/Modal';
import { roleDisplayName } from '@admin/utils/adminAuth';

export default function AdminStaffPage({ currentUser, token, onOpenAuth, onLogout }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({ TenDangNhap: '', HoTen: '', Email: '', SoDienThoai: '', MatKhau: '' });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listStaffAccounts({ page, limit: 10, ...(search ? { q: search } : {}) }, token, controller.signal)
      .then(result => {
        setRows(result.data || []);
        setMeta(result.meta || { page: 1, limit: 10, total: 0, totalPages: 0 });
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [page, search, revision, token]);

  async function handleCreate(event) {
    event.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      const payload = {
        TenDangNhap: form.TenDangNhap.trim(),
        HoTen: form.HoTen.trim(),
        Email: form.Email.trim(),
        MatKhau: form.MatKhau,
        ...(form.SoDienThoai.trim() ? { SoDienThoai: form.SoDienThoai.trim() } : {}),
      };
      const created = await createStaffAccount(payload, token);
      setCreating(false);
      setForm({ TenDangNhap: '', HoTen: '', Email: '', SoDienThoai: '', MatKhau: '' });
      setNotice(`Đã tạo tài khoản nhân viên "${created.TenDangNhap}" (${created.HoTen}).`);
      setRevision(r => r + 1);
    } catch (failure) {
      setFormError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(staff) {
    setBusy(true);
    setError('');
    setNotice('');
    const next = staff.TrangThai === 'HOAT_DONG' ? 'BI_KHOA' : 'HOAT_DONG';
    try {
      const updated = await updateStaffStatus(staff.MaTaiKhoan, next, token);
      setRows(prev => prev.map(item => (item.MaTaiKhoan === staff.MaTaiKhoan ? updated : item)));
      setNotice(`Đã ${next === 'BI_KHOA' ? 'khóa' : 'mở khóa'} tài khoản nhân viên "${updated.TenDangNhap}".`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="breadcrumb-text">Quản trị <i className="bi bi-chevron-right" /><strong>Nhân viên</strong></div>
        <div className="topbar-user">
          <button type="button" className="btn btn-light btn-sm d-inline-flex align-items-center gap-2" onClick={() => onOpenAuth('profile')}>
            <span className="avatar">{(currentUser?.HoTen || 'A').trim().charAt(0).toUpperCase()}</span>
            <span>{currentUser?.HoTen} · {roleDisplayName(currentUser)}</span>
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm ms-2" onClick={onLogout}>Đăng xuất</button>
        </div>
      </header>

      <section className="page-content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">PHÂN QUYỀN TÀI KHOẢN</div>
            <h1>Quản lý tài khoản nhân viên</h1>
            <p>Chỉ Quản trị viên mới có quyền tạo và khóa/mở khóa tài khoản Nhân viên duyệt đơn hàng.</p>
          </div>
          <button
            type="button"
            className="btn btn-primary add-button"
            disabled={busy}
            onClick={() => { setFormError(''); setCreating(true); }}
          >
            <i className="bi bi-person-plus" />Thêm nhân viên
          </button>
        </div>

        <div className="summary-card">
          <div className="summary-icon"><i className="bi bi-people" /></div>
          <div>
            <span>Tổng tài khoản nhân viên</span>
            <strong>{loading ? '—' : meta.total.toLocaleString('vi-VN')}</strong>
          </div>
        </div>

        <section className="products-panel">
          <div className="panel-heading">
            <h2>Danh sách nhân viên</h2>
            <div className="panel-tools">
              <form className="search-form" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}>
                <i className="bi bi-search" />
                <input
                  aria-label="Tìm nhân viên"
                  placeholder="Tên đăng nhập, họ tên, email…"
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                />
                <button className="btn btn-primary btn-sm">Tìm kiếm</button>
              </form>
              <button type="button" className="btn btn-light btn-sm" disabled={loading || busy} onClick={() => setRevision(r => r + 1)}>Tải lại</button>
            </div>
          </div>

          {notice && <div className="alert alert-success mx-3 mt-3" role="status">{notice}</div>}
          {error && <div className="alert alert-danger mx-3 mt-3" role="alert">{error}</div>}

          <div className="table-responsive">
            <table className="table product-table align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tên đăng nhập</th>
                  <th>Họ và tên</th>
                  <th>Email</th>
                  <th>Số điện thoại</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                  <th className="text-end">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8}><div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải…</div></td></tr>
                ) : !rows.length ? (
                  <tr><td colSpan={8}><div className="empty-state"><i className="bi bi-person-badge" /><strong>Chưa có tài khoản nhân viên</strong><span>Bấm "Thêm nhân viên" để cấp tài khoản duyệt đơn hàng.</span></div></td></tr>
                ) : rows.map(staff => (
                  <tr key={staff.MaTaiKhoan}>
                    <td>#{staff.MaTaiKhoan}</td>
                    <td><strong>{staff.TenDangNhap}</strong></td>
                    <td>{staff.HoTen}</td>
                    <td>{staff.Email}</td>
                    <td>{staff.SoDienThoai || '—'}</td>
                    <td>
                      <span className={`status-badge ${staff.TrangThai === 'HOAT_DONG' ? 'status-live' : 'status-muted'}`}>
                        {staff.TrangThai === 'HOAT_DONG' ? 'Hoạt động' : 'Bị khóa'}
                      </span>
                    </td>
                    <td>{new Date(staff.NgayTao).toLocaleDateString('vi-VN')}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className={`btn btn-sm ${staff.TrangThai === 'HOAT_DONG' ? 'btn-outline-danger' : 'btn-outline-success'}`}
                        disabled={busy}
                        onClick={() => toggleStatus(staff)}
                      >
                        {staff.TrangThai === 'HOAT_DONG' ? 'Khóa tài khoản' : 'Mở khóa'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="table-footer">
            <span>{loading ? 'Đang tải…' : `${meta.total} nhân viên`}</span>
            <nav className="pagination-controls" aria-label="Phân trang">
              <button className="page-button" disabled={busy || loading || page === 1} onClick={() => setPage(p => p - 1)}><i className="bi bi-chevron-left" /></button>
              <span>Trang {page} / {Math.max(1, meta.totalPages)}</span>
              <button className="page-button" disabled={busy || loading || page >= meta.totalPages} onClick={() => setPage(p => p + 1)}><i className="bi bi-chevron-right" /></button>
            </nav>
          </footer>
        </section>
      </section>

      {creating && (
        <Modal title="Thêm tài khoản nhân viên" busy={busy} onClose={() => setCreating(false)}>
          <form onSubmit={handleCreate}>
            <div className="modal-body-custom">
              {formError && <div className="alert alert-danger" role="alert">{formError}</div>}
              <fieldset disabled={busy} className="row g-3">
                <div className="col-md-6">
                  <label className="form-label" htmlFor="st-username">Tên đăng nhập <span className="required">*</span></label>
                  <input id="st-username" className="form-control" required minLength={3} maxLength={60} placeholder="vd: nhanvien01" value={form.TenDangNhap} onChange={e => setForm(p => ({ ...p, TenDangNhap: e.target.value }))} />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="st-fullname">Họ và tên <span className="required">*</span></label>
                  <input id="st-fullname" className="form-control" required maxLength={120} placeholder="Nguyễn Văn Nhân Viên" value={form.HoTen} onChange={e => setForm(p => ({ ...p, HoTen: e.target.value }))} />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="st-email">Email <span className="required">*</span></label>
                  <input id="st-email" type="email" className="form-control" required maxLength={150} placeholder="nv01@clothes.local" value={form.Email} onChange={e => setForm(p => ({ ...p, Email: e.target.value }))} />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="st-phone">Số điện thoại</label>
                  <input id="st-phone" className="form-control" maxLength={20} placeholder="0901234567" value={form.SoDienThoai} onChange={e => setForm(p => ({ ...p, SoDienThoai: e.target.value }))} />
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="st-password">Mật khẩu <span className="required">*</span></label>
                  <input id="st-password" type="password" className="form-control" required minLength={6} maxLength={128} placeholder="Tối thiểu 6 ký tự" value={form.MatKhau} onChange={e => setForm(p => ({ ...p, MatKhau: e.target.value }))} />
                </div>
              </fieldset>
            </div>
            <div className="modal-footer-custom">
              <button type="button" className="btn btn-light" disabled={busy} onClick={() => setCreating(false)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo nhân viên'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
