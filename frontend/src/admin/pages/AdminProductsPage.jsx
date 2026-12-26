import { useEffect, useRef, useState } from 'react';
import {
  deleteRecord,
  getNextProductCode,
  getRecord,
  listAll,
  listRecords,
  saveRecord,
} from '@admin/services/adminApi';
import Modal from '@admin/components/Modal';
import RecordForm from '@admin/components/RecordForm';
import ProductDetail from '@admin/components/ProductDetail';

const PAGE_SIZE = 10;

export default function AdminProductsPage({
  initialCategory = '',
  onNavigate,
  onBusyChange,
  currentUser,
  onOpenAuth,
  onLogout,
}) {
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [meta, setMeta] = useState({ total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory ? String(initialCategory) : '');
  const [statusFilter, setStatusFilter] = useState('');
  const [revision, setRevision] = useState(0);

  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(true);
  const [error, setError] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [notice, setNotice] = useState('');

  const [editor, setEditor] = useState(null);
  const [viewingId, setViewingId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [busy, setBusy] = useState(false);

  const pending = useRef(false);
  const editorCounter = useRef(0);

  function markBusy(value) {
    pending.current = value;
    setBusy(value);
    onBusyChange?.(value);
  }

  const reload = () => setRevision(v => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLookupLoading(true);
    setLookupError('');
    listAll('categories', controller.signal)
      .then(data => { if (!controller.signal.aborted) setCategories(data || []); })
      .catch(failure => { if (!controller.signal.aborted) setLookupError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLookupLoading(false); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    setRows([]);
    setError('');
    setMeta({ total: 0, totalPages: 0 });
    setLoading(true);
    listRecords('products', {
      page,
      limit: PAGE_SIZE,
      ...(search ? { q: search } : {}),
      ...(categoryFilter ? { MaDanhMuc: categoryFilter } : {}),
      ...(statusFilter ? { TrangThai: statusFilter } : {}),
    }, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (page > 1 && page > result.meta.totalPages) {
          setPage(Math.max(1, result.meta.totalPages));
          return;
        }
        setRows(result.data || []);
        setMeta(result.meta || { total: 0, totalPages: 0 });
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, search, categoryFilter, statusFilter, revision]);

  async function openEditor(row, mode = '') {
    if (pending.current) return;
    markBusy(true);
    setError('');
    try {
      const result = await getRecord('products', row.MaSanPham);
      setEditor({ record: result.data, mode, key: ++editorCounter.current });
    } catch (failure) {
      setError(failure.message);
    } finally {
      markBusy(false);
    }
  }

  async function handleSave(data) {
    if (pending.current) return;
    markBusy(true);
    try {
      await saveRecord('products', editor.record?.MaSanPham, data, editor.mode);
      setEditor(null);
      setNotice('Đã lưu thay đổi.');
      reload();
    } finally {
      markBusy(false);
    }
  }

  async function handleDelete() {
    if (pending.current || !deleting) return;
    markBusy(true);
    setDeleteError(null);
    try {
      await deleteRecord('products', deleting.MaSanPham);
      setDeleting(null);
      setNotice('Đã xóa sản phẩm.');
      reload();
    } catch (failure) {
      setDeleteError(failure);
    } finally {
      markBusy(false);
    }
  }

  function categoryNameOf(row) {
    if (row.DanhMuc?.TenDanhMuc) return row.DanhMuc.TenDanhMuc;
    const found = categories.find(c => c.MaDanhMuc === row.MaDanhMuc);
    return found ? found.TenDanhMuc : `#${row.MaDanhMuc}`;
  }

  const hasFilters = Boolean(categoryFilter || statusFilter);

  return (
    <>
      <header className="topbar">
        <div className="breadcrumb-text">Cửa hàng <i className="bi bi-chevron-right" /><strong>Sản phẩm</strong></div>
        <div className="topbar-user">
          {currentUser && (
            <>
              <button type="button" className="btn btn-light btn-sm d-inline-flex align-items-center gap-2" onClick={() => onOpenAuth('profile')}>
                <span className="avatar">{(currentUser.HoTen || currentUser.TenDangNhap || 'U').trim().charAt(0).toUpperCase()}</span>
                <span>{currentUser.HoTen}</span>
              </button>
              <button type="button" className="btn btn-outline-secondary btn-sm ms-2" onClick={onLogout}>Đăng xuất</button>
            </>
          )}
        </div>
      </header>

      <section className="page-content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">QUẢN LÝ CỬA HÀNG</div>
            <h1>Quản lý sản phẩm</h1>
            <p>Tạo sản phẩm cùng ảnh, quản lý thông tin, tồn kho và trạng thái bán.</p>
          </div>
          <button
            className="btn btn-primary add-button"
            disabled={busy || lookupLoading || Boolean(lookupError)}
            onClick={() => setEditor({ record: null, mode: '', key: ++editorCounter.current })}
          >
            <i className="bi bi-plus-lg" />Thêm sản phẩm
          </button>
        </div>

        <div className="summary-card">
          <div className="summary-icon"><i className="bi bi-box-seam" /></div>
          <div>
            <span>Kết quả phù hợp</span>
            <strong>{loading || error ? '—' : meta.total.toLocaleString('vi-VN')}</strong>
          </div>
        </div>

        <section className="products-panel" aria-label="Danh sách sản phẩm">
          <div className="panel-heading">
            <h2>Danh sách sản phẩm</h2>
            <div className="panel-tools">
              <form
                className="search-form"
                onSubmit={event => {
                  event.preventDefault();
                  setPage(1);
                  setSearch(searchInput.trim());
                }}
              >
                <i className="bi bi-search" />
                <input
                  aria-label="Từ khóa tìm kiếm"
                  disabled={busy}
                  maxLength={180}
                  placeholder="Tên sản phẩm hoặc mã hàng"
                  value={searchInput}
                  onChange={event => setSearchInput(event.target.value)}
                />
                <button className="btn btn-primary btn-sm" disabled={busy}>Tìm kiếm</button>
              </form>
              <button className="btn btn-light btn-sm" disabled={busy || loading} onClick={reload}>Tải lại</button>
            </div>
          </div>

          <div className="filter-bar">
            <label>
              Danh mục
              <select
                className="form-select form-select-sm"
                disabled={lookupLoading || busy}
                value={categoryFilter}
                onChange={event => { setPage(1); setCategoryFilter(event.target.value); }}
              >
                <option value="">Tất cả</option>
                {categories.map(cat => (
                  <option key={cat.MaDanhMuc} value={cat.MaDanhMuc}>{cat.TenDanhMuc}</option>
                ))}
              </select>
            </label>

            <label>
              Trạng thái
              <select
                className="form-select form-select-sm"
                disabled={busy}
                value={statusFilter}
                onChange={event => { setPage(1); setStatusFilter(event.target.value); }}
              >
                <option value="">Tất cả</option>
                <option value="DANG_BAN">Đang bán</option>
                <option value="NGUNG_BAN">Ngừng bán</option>
              </select>
            </label>

            {hasFilters && (
              <button
                className="btn btn-light btn-sm align-self-end"
                disabled={busy}
                onClick={() => { setCategoryFilter(''); setStatusFilter(''); setPage(1); }}
              >
                Bỏ bộ lọc
              </button>
            )}
          </div>

          {notice && <div className="alert alert-success mx-3 mt-3" role="status">{notice}</div>}
          {(error || lookupError) && (
            <div className="alert alert-danger mx-3 mt-3" role="alert">
              {error || `Không tải được danh mục: ${lookupError}`}{' '}
              <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={reload}>Thử lại</button>
            </div>
          )}

          {/* Bảng danh sách sản phẩm viết trực tiếp để dễ thêm/sửa cột */}
          <div className="table-responsive">
            <table className="table product-table align-middle mb-0">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tên sản phẩm</th>
                  <th>Mã hàng</th>

                  <th>Danh mục</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                  <th className="text-end">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="loading-state" role="status">
                        <span className="spinner-border spinner-border-sm" />Đang tải…
                      </div>
                    </td>
                  </tr>
                ) : !rows.length ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty-state">
                        <i className="bi bi-inbox" />
                        <strong>{error ? 'Không tải được danh sách' : 'Chưa có sản phẩm phù hợp'}</strong>
                        <span>Thêm sản phẩm mới hoặc thay đổi bộ lọc.</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.map(row => (
                  <tr key={row.MaSanPham}>
                    <td>#{row.MaSanPham}</td>

                    <td>
                      <button
                        type="button"
                        className="product-view-link product-name"
                        disabled={busy}
                        onClick={() => setViewingId(row.MaSanPham)}
                      >
                        {row.AnhDaiDien && <img className="table-image" src={row.AnhDaiDien.DuongDan} alt="" />}
                        <span>{row.TenSanPham}</span>
                      </button>
                    </td>

                    <td><span className="cell-text">{row.MaHang}</span></td>

                    <td><span className="cell-text">{row.TongTonKho ?? 0}</span></td>

                    <td>{categoryNameOf(row)}</td>

                    <td>
                      <span className={`status-badge ${row.TrangThai === 'DANG_BAN' ? 'status-live' : 'status-muted'}`}>
                        {row.TrangThai === 'DANG_BAN' ? 'Đang bán' : 'Ngừng bán'}
                      </span>
                    </td>

                    <td>{row.NgayTao ? new Date(row.NgayTao).toLocaleDateString('vi-VN') : '—'}</td>

                    <td>
                      <div className="row-actions">
                        <button type="button" className="icon-button" title={`Xem ${row.TenSanPham}`} aria-label={`Xem ${row.TenSanPham}`} disabled={busy} onClick={() => setViewingId(row.MaSanPham)}>
                          <i className="bi bi-eye" />
                        </button>
                        <button type="button" className="icon-button" title={`Ảnh của ${row.TenSanPham}`} aria-label={`Ảnh của ${row.TenSanPham}`} disabled={busy} onClick={() => onNavigate({ resource: 'images', productId: row.MaSanPham })}>
                          <i className="bi bi-images" />
                        </button>
                        <button type="button" className="icon-button" title={`Biến thể của ${row.TenSanPham}`} aria-label={`Biến thể của ${row.TenSanPham}`} disabled={busy} onClick={() => onNavigate({ resource: 'variants', productId: row.MaSanPham })}>
                          <i className="bi bi-boxes" />
                        </button>
                        <button type="button" className="icon-button" title={`Sửa ${row.TenSanPham}`} aria-label={`Sửa ${row.TenSanPham}`} disabled={busy || lookupLoading || Boolean(lookupError)} onClick={() => openEditor(row)}>
                          <i className="bi bi-pencil" />
                        </button>
                        <button type="button" className="icon-button" title={`Trạng thái bán: ${row.TenSanPham}`} aria-label={`Trạng thái bán: ${row.TenSanPham}`} disabled={busy || lookupLoading || Boolean(lookupError)} onClick={() => openEditor(row, 'status')}>
                          <i className="bi bi-toggles" />
                        </button>
                        <button type="button" className="icon-button delete-action" title={`Xóa ${row.TenSanPham}`} aria-label={`Xóa ${row.TenSanPham}`} disabled={busy} onClick={() => { setDeleting(row); setDeleteError(null); }}>
                          <i className="bi bi-trash3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="table-footer">
            <span>{loading ? 'Đang tải…' : `${meta.total} bản ghi · ${rows.length} trên trang này`}</span>
            <nav className="pagination-controls" aria-label="Phân trang">
              <button className="page-button" aria-label="Trang trước" disabled={busy || loading || page === 1} onClick={() => setPage(p => p - 1)}>
                <i className="bi bi-chevron-left" />
              </button>
              <span>Trang {page} / {Math.max(1, meta.totalPages)}</span>
              <button className="page-button" aria-label="Trang sau" disabled={busy || loading || page >= meta.totalPages} onClick={() => setPage(p => p + 1)}>
                <i className="bi bi-chevron-right" />
              </button>
            </nav>
          </footer>
        </section>

        <div className="page-footnote">CLOTHES Admin · Quản lý cửa hàng thời trang</div>
      </section>

      {editor && (
        <RecordForm
          key={editor.key}
          resource="products"
          record={editor.record}
          mode={editor.mode}
          lookups={{ categories }}
          busy={busy}
          onClose={() => setEditor(null)}
          onSave={handleSave}
          onReload={() => openEditor(editor.record, editor.mode)}
          onGenerateCode={getNextProductCode}
        />
      )}

      {viewingId != null && (
        <Modal title="Chi tiết sản phẩm" className="product-detail-dialog" onClose={() => setViewingId(null)}>
          <ProductDetail
            id={viewingId}
            onBrowseCategory={catId => { setViewingId(null); setCategoryFilter(String(catId)); setPage(1); }}
            onManage={(key, id) => { setViewingId(null); onNavigate({ resource: key, productId: id }); }}
          />
          <div className="modal-footer-custom">
            <button className="btn btn-light" onClick={() => setViewingId(null)}>Đóng</button>
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal title="Xóa sản phẩm" busy={busy} onClose={() => setDeleting(null)}>
          <div className="modal-body-custom">
            <p>Bạn muốn xóa <strong className="delete-name">{deleting.TenSanPham}</strong> (#{deleting.MaSanPham})?</p>
            <p className="field-hint">Chỉ xóa khi không còn biến thể và tham chiếu khác. Ảnh thuộc sản phẩm cũng sẽ được xóa.</p>
            {deleteError && <div className="alert alert-danger" role="alert">{deleteError.message}</div>}
          </div>
          <div className="modal-footer-custom">
            <button className="btn btn-light" disabled={busy} onClick={() => setDeleting(null)}>Hủy</button>
            <button className="btn btn-danger" disabled={busy} onClick={handleDelete}>{busy ? 'Đang xóa…' : 'Xác nhận xóa'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
