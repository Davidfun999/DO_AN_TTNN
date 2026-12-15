import { useEffect, useRef, useState } from 'react';
import { categoryTree, deleteRecord, getCart, getCurrentUser, getNextProductCode, getRecord, listAll, listRecords, logoutAccount, orderSizes, resourcePath, saveRecord, uploadProductImage } from '@/services/api';
import { fieldFor, resources } from '@/utils/resources';
import Modal from '@/components/common/Modal';
import RecordForm, { optionLabel } from '@/components/admin/RecordForm';
import ProductDetail from '@/components/admin/ProductDetail';
import StockStatus from '@/components/admin/StockStatus';
import CategoryPicker from '@/components/admin/CategoryPicker';
import AuthModal from '@/components/admin/AuthModal';
import HomePage from '@/pages/storefront/HomePage';
import AuthPage from '@/pages/auth/AuthPage';
import AdminLoginPage from '@/pages/admin/AdminLoginPage';
import StoreHeader from '@/components/common/StoreHeader';
import StoreProductPage from '@/pages/storefront/StoreProductPage';
import ShopPage from '@/pages/storefront/ShopPage';
import CartPage from '@/pages/storefront/CartPage';
import CheckoutPage from '@/pages/storefront/CheckoutPage';
import OrdersPage from '@/pages/storefront/OrdersPage';
import AdminOrdersPage from '@/pages/admin/AdminOrdersPage';
import AdminStaffPage from '@/pages/admin/AdminStaffPage';
import { canAccessPage, isAdminUser, isStrictAdmin, roleDisplayName } from '@/utils/authz';

const AUTH_TOKEN_KEY = 'clothes_auth_token';
const VALID_PAGES = new Set(['home', 'shop', 'product', 'cart', 'checkout', 'orders', 'admin', 'login', 'register', 'account']);
const APP_VARIANT = ['customer', 'admin'].includes(import.meta.env.MODE) ? import.meta.env.MODE : 'all';
const readStoredToken = () => {
  if (typeof window === 'undefined') return '';
  return window.localStorage?.getItem(AUTH_TOKEN_KEY) || window.sessionStorage?.getItem(AUTH_TOKEN_KEY) || '';
};
const writeStoredToken = (value, remember = true) => {
  if (typeof window === 'undefined') return;
  window.localStorage?.removeItem(AUTH_TOKEN_KEY);
  window.sessionStorage?.removeItem(AUTH_TOKEN_KEY);
  if (value) {
    (remember ? window.localStorage : window.sessionStorage)?.setItem(AUTH_TOKEN_KEY, value);
  }
};
function readHashRoute() {
  if (typeof window === 'undefined') return { page: 'home', params: {} };
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const head = (segments[0] || 'home').toLowerCase();
  const windowQuery = new URLSearchParams(window.location.search || '');
  const hashQuery = new URLSearchParams(queryPart || '');
  const getParam = key => hashQuery.get(key) || windowQuery.get(key);
  if (head === 'product' && /^\d+$/.test(segments[1] || '')) {
    return { page: 'product', params: { productId: Number(segments[1]) } };
  }
  const page = VALID_PAGES.has(head) && head !== 'product' ? head : 'home';
  const params = {};
  if (getParam('q')) params.q = getParam('q');
  if (getParam('categoryId')) params.categoryId = getParam('categoryId');
  if (getParam('created')) params.created = getParam('created');
  return { page, params };
}

function hashForRoute(target, params = {}) {
  if (target === 'product' && params.productId) return `#/product/${params.productId}`;
  if (target === 'shop') {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.categoryId) search.set('categoryId', String(params.categoryId));
    return `#/shop${search.toString() ? `?${search}` : ''}`;
  }
  if (target === 'orders' && params.created) {
    const search = new URLSearchParams();
    if (params.created) search.set('created', params.created);
    return `#/orders?${search}`;
  }
  return target === 'home' ? '#/' : `#/${target}`;
}

function routeForVariant(route) {
  if (APP_VARIANT === 'admin' && !['admin', 'login'].includes(route.page)) {
    return { page: 'admin', params: {} };
  }
  if (APP_VARIANT === 'customer' && route.page === 'admin') {
    return { page: 'home', params: {} };
  }
  return route;
}

function initialRoute() {
  return routeForVariant(readHashRoute());
}

function switchApp(variant, page, params = {}) {
  const url = new URL(window.location.href);
  url.port = variant === 'admin' ? '5174' : '5173';
  url.hash = hashForRoute(page, params);
  window.location.assign(url.toString());
}

const PAGE_SIZE = 10;
const labelFor = (config, key) => fieldFor(config, key)?.label || ({ NgayTao: 'Ngày tạo', DuongDan: 'Ảnh', ThuTu: 'Thứ tự', SoLuongTon: 'Tồn kho', SoBienTheSuDung: 'Biến thể sử dụng' }[key] ?? key);
function Cell({ config, column, row, lookups }) {
  const value = row[column];
  const field = fieldFor(config, column);
  if (value == null || value === '') return '—';
  if (column === 'DuongDan') return <img className="table-image" src={value} alt={`Ảnh #${row.MaAnhSanPham}`} loading="lazy" />;
  if (column === 'MaAnhSanPham') return row.AnhSanPham ? <img className="table-image" src={row.AnhSanPham.DuongDan} alt={`Ảnh #${value}`} loading="lazy" /> : `#${value}`;
  if (field?.type === 'relation') {
    const target = resources[field.source];
    const related = lookups[field.source]?.find(item => item[target.pk] === value);
    return related ? related[target.name] : `#${value}`;
  }
  if (field?.type === 'boolean') return <span className={`status-badge ${value ? 'status-live' : 'status-muted'}`}>{value ? 'Có' : 'Không'}</span>;
  if (column === 'TrangThai') return <span className={`status-badge ${value === 'DANG_BAN' ? 'status-live' : 'status-muted'}`}>{value === 'DANG_BAN' ? 'Đang bán' : 'Ngừng bán'}</span>;
  if (field?.type === 'money') return `${BigInt(value).toLocaleString('vi-VN')} ₫`;
  if (column === 'NgayTao') return new Date(value).toLocaleDateString('vi-VN');
  if (column === 'MaHex') return <span className="hex-value"><span className="color-swatch" style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(value) ? value : 'transparent' }} />{value}</span>;
  if (column === 'SoLuongTon') return <StockStatus quantity={value} threshold={row.NguongCanhBao} />;
  return <span className="cell-text" title={String(value)}>{String(value)}</span>;
}
function CategoryNodes({ nodes, onBrowse }) {
  return <ul className="category-tree">{nodes.map(node => <li key={node.MaDanhMuc}><button className="product-view-link" onClick={() => onBrowse(node.MaDanhMuc)}>{node.TenDanhMuc}</button>{!node.DangHienThi && <small> · Đang ẩn</small>}{node.children.length > 0 && <CategoryNodes nodes={node.children} onBrowse={onBrowse} />}</li>)}</ul>;
}
function OrderForm({ rows, busy, onClose, onSave }) {
  const [items, setItems] = useState(rows.map(row => ({ MaKichCo: row.MaKichCo, ThuTu: row.ThuTu })));
  const [error, setError] = useState('');
  return <Modal title="Sắp xếp kích cỡ" busy={busy} onClose={onClose}><form onSubmit={async event => {
    event.preventDefault(); setError('');
    try { await onSave(items.map(item => ({ ...item, ThuTu: Number(item.ThuTu) }))); } catch (failure) { setError(failure.message); }
  }}><div className="modal-body-custom">{error && <div role="alert" className="alert alert-danger">{error}</div>}<p className="field-hint">Số nhỏ hơn hiển thị trước. Tất cả thay đổi được lưu cùng lúc.</p><fieldset disabled={busy}>{rows.map((row, index) => <label key={row.MaKichCo} className="order-row">{row.TenKichCo}<input aria-label={`Thứ tự ${row.TenKichCo}`} className="form-control" type="number" min="0" max="2147483647" step="1" required value={items[index].ThuTu} onChange={event => setItems(current => current.map((item, i) => i === index ? { ...item, ThuTu: event.target.value } : item))} /></label>)}</fieldset></div><div className="modal-footer-custom"><button type="button" className="btn btn-light" disabled={busy} onClick={onClose}>Hủy</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thứ tự'}</button></div></form></Modal>;
}
function ResourcePage({ resource, initialProduct, initialCategory, onNavigate, onBusyChange, currentUser, onOpenAuth, onLogout }) {
  const config = resources[resource];
  const [productId, setProductId] = useState(initialProduct ? String(initialProduct) : '');
  const [scopeCategoryId, setScopeCategoryId] = useState(null);
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({});
  const [meta, setMeta] = useState({ total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(initialCategory ? { MaDanhMuc: String(initialCategory) } : {});
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(true);
  const [error, setError] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [tree, setTree] = useState(null);
  const [ordering, setOrdering] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const editorCounter = useRef(0);
  // Infer the category when opening images or variants directly from a product.
  const selectedProduct = lookups.products?.find(row => String(row.MaSanPham) === productId);
  const categoryId = scopeCategoryId ?? (selectedProduct ? String(selectedProduct.MaDanhMuc) : '');
  const productOptions = config.scoped
    ? (lookups.products || []).filter(row => categoryId && String(row.MaDanhMuc) === categoryId)
    : lookups.products || [];
  const endpoint = config.scoped && !productId ? null : resourcePath(resource, productId);
  function markBusy(value) { pending.current = value; setBusy(value); onBusyChange(value); }
  const reload = () => setRevision(value => value + 1);
  const navigate = (key, id, categoryId) => onNavigate({ resource: key, productId: id, categoryId });
  function changeProduct(value) {
    setProductId(value);
    setPage(1); setFilters({}); setSearch(''); setSearchInput(''); setNotice('');
    setRows([]); setMeta({ total: 0, totalPages: 0 });
    setEditor(null); setDeleting(null); setDeleteError(null);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLookupLoading(true); setLookupError('');
    const fields = [...config.fields, ...(config.createExtra || []), ...Object.values(config.actions || {}).flatMap(action => action.fields)];
    const sources = [...new Set([...fields.filter(field => field.source && field.source !== 'images').map(field => field.source), ...(config.scoped ? ['products', 'categories'] : [])])];
    Promise.all([
      ...sources.map(async source => [source, await listAll(source, controller.signal)]),
      ...(resource === 'variants' && productId ? [(async () => ['images', await listAll(resourcePath('images', productId), controller.signal, { selectable: true })])()] : []),
    ]).then(entries => { if (!controller.signal.aborted) setLookups(Object.fromEntries(entries)); })
      .catch(failure => { if (!controller.signal.aborted) setLookupError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLookupLoading(false); });
    return () => controller.abort();
  }, [config, resource, productId, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setRows([]); setError(''); setMeta({ total: 0, totalPages: 0 });
    if (!endpoint) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    listRecords(endpoint, { page, limit: PAGE_SIZE, ...(search ? { q: search } : {}), ...filters }, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (page > 1 && page > result.meta.totalPages) { setPage(Math.max(1, result.meta.totalPages)); return; }
        setRows(result.data); setMeta(result.meta);
      }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, page, search, filters, revision]);

  async function openEditor(row, mode = '') {
    if (pending.current) return;
    markBusy(true); setError('');
    try {
      const result = await getRecord(endpoint, row[config.pk]);
      // Refresh active choices when opening an editor, not just when the list first loaded.
      if (resource === 'variants') {
        const images = await listAll(resourcePath('images', productId), undefined, { selectable: true });
        setLookups(current => ({ ...current, images }));
      }
      setEditor({ record: result.data, mode, key: ++editorCounter.current });
    } catch (failure) { setError(failure.message); }
    finally { markBusy(false); }
  }
  async function uploadImage(file) {
    if (pending.current) throw new Error('Vui lòng chờ thao tác hiện tại hoàn tất.');
    markBusy(true);
    try {
      const image = await uploadProductImage(productId, file);
      setLookups(current => ({ ...current, images: [...(current.images || []).filter(row => row.MaAnhSanPham !== image.MaAnhSanPham), image] }));
      return image;
    } finally { markBusy(false); }
  }
  async function save(data) {
    if (pending.current) return;
    markBusy(true);
    try {
      await saveRecord(endpoint, editor.record?.[config.pk], data, editor.mode);
      setEditor(null); setNotice('Đã lưu thay đổi.'); reload();
    } finally { markBusy(false); }
  }
  async function remove() {
    if (pending.current) return;
    markBusy(true); setDeleteError(null);
    try {
      await deleteRecord(endpoint, deleting[config.pk], resource === 'variants' ? deleting.PhienBan : undefined);
      setDeleting(null); setNotice('Đã xóa bản ghi.'); reload();
    } catch (failure) { setDeleteError(failure); }
    finally { markBusy(false); }
  }
  async function extra(action) {
    if (pending.current) return;
    markBusy(true); setError('');
    try {
      if (action === 'tree') setTree((await categoryTree()).data);
      else {
        const sizes = await listAll('sizes');
        if (!sizes.length) { setNotice('Chưa có kích cỡ để sắp xếp.'); return; }
        if (sizes.length > 1000) throw new Error('Chỉ sắp xếp tối đa 1000 kích cỡ mỗi lần.');
        setOrdering(sizes);
      }
    } catch (failure) { setError(failure.message); }
    finally { markBusy(false); }
  }
  const name = row => resource === 'images' ? `ảnh #${row.MaAnhSanPham}` : row[config.name];
  function actionButton(label, icon, onClick, disabled = false, danger = false) {
    return <button type="button" className={`icon-button ${danger ? 'delete-action' : ''}`} title={label} aria-label={label} disabled={busy || disabled} onClick={onClick}><i className={`bi bi-${icon}`} /></button>;
  }
  const scopeReady = !config.scoped || Boolean(productId);
  return <>
    <header className="topbar">
      <div className="breadcrumb-text">Cửa hàng <i className="bi bi-chevron-right" /><strong>{config.label}</strong></div>
      <div className="topbar-user">
        {currentUser ? (
          <>
            <button type="button" className="btn btn-light btn-sm d-inline-flex align-items-center gap-2" onClick={() => onOpenAuth('profile')}>
              <span className="avatar">{(currentUser.HoTen || currentUser.TenDangNhap || 'U').trim().charAt(0).toUpperCase()}</span>
              <span>{currentUser.HoTen}</span>
            </button>
            <button type="button" className="btn btn-outline-secondary btn-sm ms-2" onClick={onLogout}>Đăng xuất</button>
          </>
        ) : (
          <div className="d-inline-flex align-items-center gap-2">
            <button type="button" className="btn btn-light btn-sm" onClick={() => onOpenAuth('login')}>Đăng nhập</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenAuth('register')}>Đăng ký</button>
          </div>
        )}
      </div>
    </header>
    <section className="page-content">
      <div className="page-heading"><div><div className="eyebrow">QUẢN LÝ CỬA HÀNG</div><h1>Quản lý {config.label.toLowerCase()}</h1><p>{config.description}</p></div><button className="btn btn-primary add-button" disabled={busy || lookupLoading || Boolean(lookupError) || !scopeReady} onClick={() => setEditor({ record: null, mode: '', key: ++editorCounter.current })}><i className="bi bi-plus-lg" />Thêm {config.label.toLowerCase()}</button></div>
      {config.scoped && <div className="product-scope">
        <div className="row g-3">
          <div className="col-md-6">
            <CategoryPicker categories={lookups.categories || []} value={categoryId} disabled={busy || lookupLoading || Boolean(lookupError)} onChange={value => { setScopeCategoryId(value); changeProduct(''); }} />
          </div>
          <div className="col-md-6">
            <label htmlFor="scope-product">Sản phẩm đang quản lý</label>
            <select id="scope-product" className="form-select" disabled={busy || lookupLoading || Boolean(lookupError) || !categoryId || !productOptions.length} value={productId} onChange={event => changeProduct(event.target.value)}>
              <option value="">{!categoryId ? 'Chọn danh mục trước' : 'Chọn sản phẩm'}</option>
              {productOptions.map(row => <option key={row.MaSanPham} value={row.MaSanPham}>{optionLabel('products', row)}</option>)}
            </select>
            {categoryId && !lookupLoading && !lookupError && !productOptions.length && <small className="field-hint" role="status">{lookups.categories?.some(row => String(row.MaDanhMucCha) === categoryId) ? 'Chọn danh mục con để tìm sản phẩm.' : 'Danh mục này chưa có sản phẩm.'}</small>}
          </div>
        </div>
        {productId && <div className="scope-links"><button className="btn btn-light btn-sm" disabled={busy} onClick={() => setViewing(Number(productId))}>Xem sản phẩm</button><button className="btn btn-light btn-sm" disabled={busy} onClick={() => navigate(resource === 'images' ? 'variants' : 'images', productId)}>{resource === 'images' ? 'Quản lý biến thể' : 'Quản lý ảnh'}</button></div>}
      </div>}
      <div className="summary-card"><div className="summary-icon"><i className={`bi bi-${config.icon}`} /></div><div><span>{config.scoped ? 'Trong sản phẩm đã chọn' : 'Kết quả phù hợp'}</span><strong>{loading || error || !scopeReady ? '—' : meta.total.toLocaleString('vi-VN')}</strong></div></div>
      <section className="products-panel" aria-label={`Danh sách ${config.label.toLowerCase()}`}>
        <div className="panel-heading"><h2>Danh sách {config.label.toLowerCase()}</h2><div className="panel-tools">
          {config.search && <form className="search-form" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}><i className="bi bi-search" /><input aria-label="Từ khóa tìm kiếm" disabled={busy || !scopeReady} maxLength={180} placeholder={config.search} value={searchInput} onChange={event => setSearchInput(event.target.value)} /><button className="btn btn-primary btn-sm" disabled={busy || !scopeReady}>Tìm kiếm</button></form>}
          {resource === 'categories' && <button className="btn btn-light btn-sm" disabled={busy} onClick={() => extra('tree')}>Xem cây</button>}
          {resource === 'sizes' && <button className="btn btn-light btn-sm" disabled={busy} onClick={() => extra('order')}>Sắp xếp</button>}
          <button className="btn btn-light btn-sm" disabled={busy || loading} onClick={reload}>Tải lại</button>
        </div></div>
        {config.filters.length > 0 && <div className="filter-bar">{config.filters.map(key => {
          const field = fieldFor(config, key);
          return <label key={key}>{field.label}<select className="form-select form-select-sm" disabled={lookupLoading || busy || !scopeReady} value={filters[key] || ''} onChange={event => { setPage(1); setFilters(current => ({ ...current, [key]: event.target.value })); }}><option value="">Tất cả</option>{key === 'MaDanhMucCha' && <option value="root">Danh mục gốc</option>}{field.type === 'boolean' ? <><option value="true">Có</option><option value="false">Không</option></> : field.type === 'select' ? field.options.map(([value, label]) => <option key={value} value={value}>{label}</option>) : (lookups[field.source] || []).map(row => <option key={row[resources[field.source].pk]} value={row[resources[field.source].pk]}>{optionLabel(field.source, row)}</option>)}</select></label>;
        })}{Object.values(filters).some(Boolean) && <button className="btn btn-light btn-sm align-self-end" disabled={busy} onClick={() => { setFilters({}); setPage(1); }}>Bỏ bộ lọc</button>}</div>}
        {notice && <div className="alert alert-success mx-3 mt-3" role="status">{notice}</div>}
        {(error || lookupError) && <div className="alert alert-danger mx-3 mt-3" role="alert">{error || `Không tải được dữ liệu liên kết: ${lookupError}`} <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={reload}>Thử lại</button></div>}
        <div className="table-responsive"><table className="table product-table align-middle mb-0"><thead><tr><th>ID</th>{config.columns.map(column => <th key={column}>{labelFor(config, column)}</th>)}<th className="text-end">Thao tác</th></tr></thead><tbody>
          {loading ? <tr><td colSpan={config.columns.length + 2}><div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải…</div></td></tr> : !rows.length ? <tr><td colSpan={config.columns.length + 2}><div className="empty-state"><i className="bi bi-inbox" /><strong>{!scopeReady ? 'Chọn sản phẩm để bắt đầu' : error ? 'Không tải được danh sách' : 'Chưa có dữ liệu phù hợp'}</strong><span>{!scopeReady ? 'Ảnh và biến thể được quản lý trong từng sản phẩm.' : 'Thêm bản ghi mới hoặc thay đổi bộ lọc.'}</span></div></td></tr> : rows.map(row => <tr key={row[config.pk]}>
            <td>#{row[config.pk]}</td>{config.columns.map(column => <td key={column}>{resource === 'products' && column === 'TenSanPham' ? <button className="product-view-link product-name" disabled={busy} onClick={() => setViewing(row.MaSanPham)}>{row.AnhDaiDien && <img className="table-image" src={row.AnhDaiDien.DuongDan} alt="" />}<span>{row.TenSanPham}</span></button> : resource === 'categories' && column === 'TenDanhMuc' ? <button className="product-view-link" disabled={busy} onClick={() => navigate('products', null, row.MaDanhMuc)}>{row.TenDanhMuc}</button> : resource === 'variants' && column === 'SoLuongTon' ? <div className="d-inline-flex align-items-center gap-2"><StockStatus quantity={row.SoLuongTon} threshold={row.NguongCanhBao} /><button type="button" className="btn btn-outline-primary btn-sm py-0 px-2" disabled={busy} onClick={() => openEditor(row, 'stock')}>Sửa SL</button></div> : <Cell config={config} column={column} row={row} lookups={lookups} />}</td>)}
            <td><div className="row-actions">
              {resource === 'products' && <>{actionButton(`Xem ${name(row)}`, 'eye', () => setViewing(row.MaSanPham))}{actionButton(`Ảnh của ${name(row)}`, 'images', () => navigate('images', row.MaSanPham))}{actionButton(`Biến thể của ${name(row)}`, 'boxes', () => navigate('variants', row.MaSanPham))}</>}
              {resource !== 'images' && actionButton(`Sửa ${name(row)}`, 'pencil', () => openEditor(row), lookupLoading || Boolean(lookupError) || (resource === 'variants' && !row.MaAnhSanPham))}
              {Object.entries(config.actions || {}).map(([mode, action]) => <span key={mode}>{actionButton(`${action.label}: ${name(row)}`, { stock: 'box-seam', status: 'toggles', visibility: 'eye', image: 'image', threshold: 'bell', file: 'arrow-repeat' }[mode], () => openEditor(row, mode), lookupLoading || Boolean(lookupError) || (resource === 'variants' && !row.MaAnhSanPham && mode !== 'image' && mode !== 'stock'))}</span>)}
              {actionButton(`Xóa ${name(row)}`, 'trash3', () => { setDeleting(row); setDeleteError(null); }, false, true)}
            </div>{resource === 'variants' && !row.MaAnhSanPham && <small className="text-danger">Cần chọn ảnh trước khi sửa</small>}</td>
          </tr>)}
        </tbody></table></div>
        <footer className="table-footer"><span>{loading ? 'Đang tải…' : `${meta.total} bản ghi · ${rows.length} trên trang này`}</span><nav className="pagination-controls" aria-label="Phân trang"><button className="page-button" aria-label="Trang trước" disabled={busy || loading || page === 1} onClick={() => setPage(value => value - 1)}><i className="bi bi-chevron-left" /></button><span>Trang {page} / {Math.max(1, meta.totalPages)}</span><button className="page-button" aria-label="Trang sau" disabled={busy || loading || page >= meta.totalPages} onClick={() => setPage(value => value + 1)}><i className="bi bi-chevron-right" /></button></nav></footer>
      </section><div className="page-footnote">CLOTHES Admin · Quản lý cửa hàng thời trang</div>
    </section>
    {editor && <RecordForm key={editor.key} resource={resource} record={editor.record} mode={editor.mode} lookups={lookups} busy={busy} selectedProduct={selectedProduct} onClose={() => setEditor(null)} onSave={save} onReload={() => openEditor(editor.record, editor.mode)} onImages={() => navigate('images', productId)} onUploadImage={uploadImage} onAdjustStock={() => openEditor(editor.record, 'stock')} onGenerateCode={getNextProductCode} />}
    {viewing != null && <Modal title="Chi tiết sản phẩm" className="product-detail-dialog" onClose={() => setViewing(null)}><ProductDetail id={viewing} onBrowseCategory={id => navigate('products', null, id)} onManage={(key, id) => navigate(key, id)} /><div className="modal-footer-custom"><button className="btn btn-light" onClick={() => setViewing(null)}>Đóng</button></div></Modal>}
    {tree && <Modal title="Cây danh mục" onClose={() => setTree(null)}><div className="modal-body-custom">{tree.length ? <CategoryNodes nodes={tree} onBrowse={id => navigate('products', null, id)} /> : <p>Chưa có danh mục.</p>}</div></Modal>}
    {ordering && <OrderForm rows={ordering} busy={busy} onClose={() => setOrdering(null)} onSave={async items => { if (pending.current) return; markBusy(true); try { await orderSizes(items); setOrdering(null); setNotice('Đã lưu thứ tự kích cỡ.'); reload(); } finally { markBusy(false); } }} />}
    {deleting && <Modal title={`Xóa ${config.label.toLowerCase()}`} busy={busy} onClose={() => setDeleting(null)}><div className="modal-body-custom"><p>Bạn muốn xóa <strong className="delete-name">{name(deleting)}</strong> (#{deleting[config.pk]})?</p><p className="field-hint">{resource === 'products' ? 'Chỉ xóa khi không còn biến thể và tham chiếu khác. Ảnh thuộc sản phẩm cũng sẽ được xóa.' : resource === 'images' ? 'Không thể xóa ảnh đang được biến thể sử dụng hoặc ảnh đang dùng cuối cùng.' : 'Dữ liệu đang được sử dụng sẽ không thể xóa.'}</p>{deleteError && <div className="alert alert-danger" role="alert">{deleteError.message}{deleteError.errorKey === 'STALE_VERSION' && <button className="btn btn-sm btn-outline-danger d-block mt-2" disabled={busy} onClick={() => { setDeleting(null); reload(); }}>Đóng và tải lại</button>}</div>}</div><div className="modal-footer-custom"><button className="btn btn-light" disabled={busy} onClick={() => setDeleting(null)}>Hủy</button><button className="btn btn-danger" disabled={busy || deleteError?.errorKey === 'STALE_VERSION'} onClick={remove}>{busy ? 'Đang xóa…' : 'Xác nhận xóa'}</button></div></Modal>}
  </>;
}
export function AdminPortal({ currentUser, token = '', onOpenAuth, onLogout, onBackHome }) {
  const fullAdmin = isStrictAdmin(currentUser);
  const [location, setLocation] = useState(() => ({ resource: fullAdmin ? 'products' : 'admin_orders' }));
  const [busy, setBusy] = useState(false);

  const activeResource = !fullAdmin ? 'admin_orders' : location.resource;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button type="button" className="brand admin-brand-btn" onClick={onBackHome} aria-label="CLOTHES về trang chủ">
          <span className="brand-mark"><i className="bi bi-bag-heart-fill" /></span>
          <span>CLOTHES<small>FASHION STORE</small></span>
        </button>
        <button type="button" className="btn btn-sm mb-3 w-100 admin-home-btn" disabled={busy} onClick={onBackHome}>
          <i className="bi bi-house-door me-1" />Về trang chủ
        </button>

        {fullAdmin && (
          <>
            <div className="sidebar-label">QUẢN LÝ SẢN PHẨM</div>
            <nav className="resource-nav" aria-label="Mục quản lý">
              {Object.entries(resources).map(([key, config]) => (
                <button key={key} className={`nav-link ${key === activeResource ? 'active' : ''}`} aria-current={key === activeResource ? 'page' : undefined} disabled={busy} onClick={() => setLocation({ resource: key })}>
                  <i className={`bi bi-${config.icon}`} />{config.label}
                </button>
              ))}
            </nav>
          </>
        )}

        <div className="sidebar-label">VẬN HÀNH & NHÂN SỰ</div>
        <nav className="resource-nav" aria-label="Vận hành">
          <button
            className={`nav-link ${activeResource === 'admin_orders' ? 'active' : ''}`}
            aria-current={activeResource === 'admin_orders' ? 'page' : undefined}
            disabled={busy}
            onClick={() => setLocation({ resource: 'admin_orders' })}
          >
            <i className="bi bi-receipt-cutoff" />Duyệt đơn hàng
          </button>
          {fullAdmin && (
            <button
              className={`nav-link ${activeResource === 'admin_staff' ? 'active' : ''}`}
              aria-current={activeResource === 'admin_staff' ? 'page' : undefined}
              disabled={busy}
              onClick={() => setLocation({ resource: 'admin_staff' })}
            >
              <i className="bi bi-people" />Nhân viên
            </button>
          )}
        </nav>

        <div className="sidebar-tip">
          <div className="tip-icon"><i className="bi bi-lightbulb" /></div>
          <strong>{fullAdmin ? 'Quyền Quản trị viên' : 'Quyền Nhân viên'}</strong>
          <p>{fullAdmin ? 'Quản lý toàn bộ sản phẩm, đơn hàng và cấp tài khoản cho nhân viên.' : 'Nhân viên phụ trách xác nhận đơn hàng, bàn giao vận chuyển và xử lý yêu cầu hủy.'}</p>
        </div>
        <div className="sidebar-footer">Cửa hàng thời trang</div>
      </aside>
      <main className="main-content">
        {activeResource === 'admin_orders' ? (
          <AdminOrdersPage
            currentUser={currentUser}
            token={token}
            onOpenAuth={onOpenAuth}
            onLogout={onLogout}
          />
        ) : activeResource === 'admin_staff' && fullAdmin ? (
          <AdminStaffPage
            currentUser={currentUser}
            token={token}
            onOpenAuth={onOpenAuth}
            onLogout={onLogout}
          />
        ) : (
          <ResourcePage
            key={`${activeResource}:${location.productId || ''}:${location.categoryId || ''}`}
            resource={activeResource}
            initialProduct={location.productId}
            initialCategory={location.categoryId}
            onNavigate={setLocation}
            onBusyChange={setBusy}
            currentUser={currentUser}
            onOpenAuth={onOpenAuth}
            onLogout={onLogout}
          />
        )}
      </main>
    </div>
  );
}

function AccessGuard({ access, currentUser, onNavigatePage }) {
  const isForbidden = access.reason === 'FORBIDDEN';
  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} />
      <div className="guard-shell">
        <div className="guard-card">
          <div className={`guard-icon ${isForbidden ? 'guard-icon-danger' : ''}`}>
            <i className={`bi ${isForbidden ? 'bi-shield-x' : 'bi-lock'}`} />
          </div>
          <div className="eyebrow">{isForbidden ? '403 · KHÔNG ĐỦ QUYỀN' : 'YÊU CẦU ĐĂNG NHẬP'}</div>
          <h1>{isForbidden ? 'Không có quyền truy cập' : 'Vui lòng đăng nhập để tiếp tục'}</h1>
          <p>{access.message}</p>
          {currentUser && (
            <div className="guard-user-note">
              Đang đăng nhập: <strong>{currentUser.HoTen}</strong> ({roleDisplayName(currentUser)})
            </div>
          )}
          <div className="guard-actions">
            <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('home')}>
              Về trang chủ
            </button>
            {!currentUser && (
              <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('login')}>
                ĐĂNG NHẬP
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ModulePlaceholder({ page, currentUser, onNavigatePage }) {
  const meta = {
    shop: { icon: 'bi-grid', title: 'Cửa hàng & Tìm lọc sản phẩm', desc: 'Trang duyệt danh sách sản phẩm, tìm kiếm theo từ khóa và lọc theo danh mục, màu sắc, kích cỡ sẽ được xây dựng tiếp theo.' },
    cart: { icon: 'bi-cart3', title: 'Giỏ hàng & Đặt hàng', desc: 'Chức năng thêm biến thể vào giỏ hàng, chỉnh số lượng và đặt hàng sẽ kết nối với bảng gio_hang và don_hang.' },
    orders: { icon: 'bi-receipt', title: 'Đơn hàng của tôi', desc: 'Theo dõi trạng thái đơn hàng, lịch sử giao hàng và gửi yêu cầu hủy đơn.' },
  }[page] || { icon: 'bi-compass', title: 'Khu vực khách hàng', desc: '' };

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} />
      <div className="guard-shell">
        <div className="guard-card">
          <div className="guard-icon"><i className={`bi ${meta.icon}`} /></div>
          <div className="eyebrow">CLOTHES · FASHION STORE</div>
          <h1>{meta.title}</h1>
          <p>{meta.desc}</p>
          <div className="guard-actions">
            <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('home')}>
              VỀ TRANG CHỦ
            </button>
            {isAdminUser(currentUser) && (
              <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('admin')}>
                Vào trang quản trị
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(initialRoute);
  const [authToken, setAuthToken] = useState(readStoredToken);
  const [currentUser, setCurrentUser] = useState(null);
  const [authNotice, setAuthNotice] = useState('');
  const [authLoading, setAuthLoading] = useState(() => Boolean(readStoredToken()));
  const [authModalMode, setAuthModalMode] = useState(null);
  const [cartCount, setCartCount] = useState(0);
  const page = route.page;

  useEffect(() => {
    const onHashChange = () => setRoute(routeForVariant(readHashRoute()));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (APP_VARIANT === 'admin') {
      setCartCount(0);
      return undefined;
    }
    const controller = new AbortController();
    getCart(authToken, controller.signal)
      .then(data => setCartCount(data?.TongSoLuong || 0))
      .catch(() => {});
    return () => controller.abort();
  }, [authToken]);

  useEffect(() => {
    if (!authToken) {
      setCurrentUser(null);
      setAuthLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setAuthLoading(true);
    getCurrentUser(authToken, controller.signal)
      .then(result => {
        if (APP_VARIANT === 'admin' && !isAdminUser(result.data)) {
          writeStoredToken('');
          setAuthToken('');
          setCurrentUser(null);
          setAuthNotice('Phiên đăng nhập trước không có quyền quản trị. Hãy đăng nhập bằng tài khoản quản trị hoặc nhân viên.');
          setAuthLoading(false);
          return;
        }
        setCurrentUser(result.data);
        setAuthLoading(false);
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        if (error.status === 401 || error.status === 403) {
          writeStoredToken('');
          setAuthToken('');
          setCurrentUser(null);
        }
        setAuthLoading(false);
      });
    return () => controller.abort();
  }, [authToken]);

  function navigatePage(nextPage, params = {}) {
    const target = VALID_PAGES.has(nextPage) ? nextPage : 'home';
    if (APP_VARIANT === 'customer' && target === 'admin') {
      switchApp('admin', 'admin');
      return;
    }
    if (APP_VARIANT === 'admin' && !['admin', 'login'].includes(target)) {
      switchApp('customer', target, params);
      return;
    }
    setRoute({ page: target, params });
    if (typeof window !== 'undefined') {
      const hash = hashForRoute(target, params);
      if (window.location.hash !== hash) window.location.hash = hash;
      window.scrollTo?.({ top: 0, behavior: 'instant' });
    }
  }

  function handleAuthSuccess({ token, user }, remember = true) {
    writeStoredToken(token, remember);
    setAuthToken(token);
    setCurrentUser(user);
    setAuthLoading(false);
    setAuthModalMode(null);
    if (APP_VARIANT === 'admin') {
      setAuthNotice('');
      navigatePage('admin');
    } else if (page === 'login' || page === 'register') {
      navigatePage(isAdminUser(user) ? 'admin' : 'home');
    }
  }

  async function handleLogout() {
    const token = authToken;
    writeStoredToken('');
    setAuthToken('');
    setCurrentUser(null);
    setAuthLoading(false);
    setAuthModalMode(null);
    if (APP_VARIANT === 'admin') navigatePage('login');
    else if (page === 'admin' || page === 'orders' || page === 'account' || page === 'checkout') navigatePage('home');
    if (token) {
      try { await logoutAccount(token); } catch { /* stateless token already cleared */ }
    }
  }

  const syncCart = data => setCartCount(data?.TongSoLuong || 0);
  const access = canAccessPage(page, currentUser);
  let content;
  if (APP_VARIANT === 'admin' && page === 'login') {
    content = authLoading
      ? <div className="guard-shell"><div className="loading-state" role="status">Đang kiểm tra phiên đăng nhập…</div></div>
      : <AdminLoginPage onAuthSuccess={handleAuthSuccess} notice={authNotice} />;
  } else if (page === 'home') {
    content = (
      <HomePage
        currentUser={currentUser}
        cartCount={cartCount}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'shop') {
    content = (
      <ShopPage
        initialQuery={route.params}
        currentUser={currentUser}
        cartCount={cartCount}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'product' && route.params?.productId) {
    content = (
      <StoreProductPage
        productId={route.params.productId}
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'cart') {
    content = (
      <CartPage
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'login' || page === 'register' || page === 'account') {
    if (authLoading) {
      content = (
        <div className="guard-shell">
          <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang kiểm tra tài khoản…</div>
        </div>
      );
    } else if (page === 'account' && !currentUser) {
      content = (
        <AuthPage
          page="login"
          currentUser={null}
          token=""
          cartCount={cartCount}
          onNavigatePage={navigatePage}
          onAuthSuccess={handleAuthSuccess}
          onUserUpdate={setCurrentUser}
          onLogout={handleLogout}
        />
      );
    } else {
      content = (
        <AuthPage
          page={page}
          currentUser={currentUser}
          token={authToken}
          cartCount={cartCount}
          onNavigatePage={navigatePage}
          onAuthSuccess={handleAuthSuccess}
          onUserUpdate={setCurrentUser}
          onLogout={handleLogout}
        />
      );
    }
  } else if (authLoading) {
    content = (
      <div className="guard-shell">
        <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang kiểm tra quyền truy cập…</div>
      </div>
    );
  } else if (APP_VARIANT === 'admin' && page === 'admin' && !isAdminUser(currentUser)) {
    content = <AdminLoginPage onAuthSuccess={handleAuthSuccess} notice={authNotice} />;
  } else if (!access.allowed) {
    content = (
      <AccessGuard
        access={access}
        currentUser={currentUser}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'admin') {
    content = (
      <AdminPortal
        currentUser={currentUser}
        token={authToken}
        onOpenAuth={setAuthModalMode}
        onLogout={handleLogout}
        onBackHome={() => navigatePage('home')}
      />
    );
  } else if (page === 'checkout') {
    content = (
      <CheckoutPage
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  } else if (page === 'orders') {
    content = (
      <OrdersPage
        initialParams={route.params}
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onNavigatePage={navigatePage}
      />
    );
  } else {
    content = (
      <ModulePlaceholder
        page={page}
        currentUser={currentUser}
        onNavigatePage={navigatePage}
      />
    );
  }

  return (
    <>
      {content}
      {authModalMode && (
        <AuthModal
          mode={authModalMode}
          user={currentUser}
          token={authToken}
          onClose={() => setAuthModalMode(null)}
          onAuthSuccess={handleAuthSuccess}
          onUserUpdate={setCurrentUser}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}
