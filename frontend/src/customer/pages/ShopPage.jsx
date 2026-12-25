import { useEffect, useState } from 'react';
import { getStoreFilters, listStoreProducts } from '@customer/services/customerApi';
import StoreHeader from '@customer/components/StoreHeader';
import '@customer/assets/styles/storefront.css';

function formatPriceRange(min, max) {
  if (min == null) return 'Liên hệ';
  const minText = `${BigInt(min).toLocaleString('vi-VN')}đ`;
  if (max == null || min === max) return minText;
  return `${minText} – ${BigInt(max).toLocaleString('vi-VN')}đ`;
}

export default function ShopPage({ initialQuery = {}, currentUser, cartCount = 0, onNavigatePage }) {
  const [filterOptions, setFilterOptions] = useState({ categories: [], colors: [], sizes: [] });
  const [q, setQ] = useState(initialQuery.q || '');
  const [categoryId, setCategoryId] = useState(initialQuery.categoryId ? String(initialQuery.categoryId) : '');
  const [colorId, setColorId] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [giaMin, setGiaMin] = useState('');
  const [giaMax, setGiaMax] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setQ(initialQuery.q || '');
    setCategoryId(initialQuery.categoryId ? String(initialQuery.categoryId) : '');
    setPage(1);
  }, [initialQuery.q, initialQuery.categoryId]);

  useEffect(() => {
    const controller = new AbortController();
    getStoreFilters(controller.signal)
      .then(data => setFilterOptions(data || { categories: [], colors: [], sizes: [] }))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listStoreProducts({
      q: q.trim(),
      MaDanhMuc: categoryId,
      MaMau: colorId,
      MaKichCo: sizeId,
      GiaMin: giaMin.trim(),
      GiaMax: giaMax.trim(),
      sort,
      page,
      limit: 12,
    }, controller.signal)
      .then(result => {
        setProducts(result.data || []);
        setMeta(result.meta || { page: 1, limit: 12, total: 0, totalPages: 0 });
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [q, categoryId, colorId, sizeId, giaMin, giaMax, sort, page]);

  function resetFilters() {
    setQ('');
    setCategoryId('');
    setColorId('');
    setSizeId('');
    setGiaMin('');
    setGiaMax('');
    setSort('newest');
    setPage(1);
  }

  const hasActiveFilter = Boolean(q || categoryId || colorId || sizeId || giaMin || giaMax);

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount} />

      <main className="ivy-main">
        <div className="ivy-container ivy-shop-wrap">
          <nav className="ivy-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigatePage('home')}>Trang chủ</button>
            <span>/</span>
            <strong>Sản phẩm</strong>
          </nav>

          <div className="ivy-shop-layout">
            <aside className="ivy-shop-sidebar">
              <div className="ivy-filter-head">
                <h2>BỘ LỌC</h2>
                {hasActiveFilter && (
                  <button type="button" className="ivy-text-link" onClick={resetFilters}>Xóa tất cả</button>
                )}
              </div>

              <div className="ivy-filter-block">
                <h3>Từ khóa</h3>
                <input
                  type="search"
                  className="ivy-input ivy-input-sm"
                  placeholder="Tên hoặc mã sản phẩm…"
                  value={q}
                  onChange={e => { setQ(e.target.value); setPage(1); }}
                />
              </div>

              <div className="ivy-filter-block">
                <h3>Danh mục</h3>
                <div className="ivy-filter-list">
                  <button
                    type="button"
                    className={`ivy-filter-item ${categoryId === '' ? 'active' : ''}`}
                    onClick={() => { setCategoryId(''); setPage(1); }}
                  >
                    Tất cả danh mục
                  </button>
                  {filterOptions.categories.map(cat => (
                    <button
                      key={cat.MaDanhMuc}
                      type="button"
                      className={`ivy-filter-item ${categoryId === String(cat.MaDanhMuc) ? 'active' : ''}`}
                      onClick={() => { setCategoryId(String(cat.MaDanhMuc)); setPage(1); }}
                    >
                      {cat.TenDanhMuc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ivy-filter-block">
                <h3>Màu sắc</h3>
                <div className="ivy-color-list">
                  {filterOptions.colors.map(color => (
                    <button
                      key={color.MaMau}
                      type="button"
                      className={`ivy-color-chip ${colorId === String(color.MaMau) ? 'active' : ''}`}
                      onClick={() => { setColorId(prev => prev === String(color.MaMau) ? '' : String(color.MaMau)); setPage(1); }}
                    >
                      <span className="ivy-color-dot" style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(color.MaHex || '') ? color.MaHex : '#cccccc' }} />
                      <span>{color.TenMau}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="ivy-filter-block">
                <h3>Kích cỡ</h3>
                <div className="ivy-size-list">
                  {filterOptions.sizes.map(size => (
                    <button
                      key={size.MaKichCo}
                      type="button"
                      className={`ivy-size-btn ${sizeId === String(size.MaKichCo) ? 'active' : ''}`}
                      onClick={() => { setSizeId(prev => prev === String(size.MaKichCo) ? '' : String(size.MaKichCo)); setPage(1); }}
                    >
                      {size.TenKichCo}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ivy-filter-block">
                <h3>Khoảng giá (VNĐ)</h3>
                <div className="ivy-price-inputs">
                  <input
                    type="number"
                    min="0"
                    className="ivy-input ivy-input-sm"
                    placeholder="Từ"
                    value={giaMin}
                    onChange={e => { setGiaMin(e.target.value); setPage(1); }}
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min="0"
                    className="ivy-input ivy-input-sm"
                    placeholder="Đến"
                    value={giaMax}
                    onChange={e => { setGiaMax(e.target.value); setPage(1); }}
                  />
                </div>
              </div>
            </aside>

            <section className="ivy-shop-content">
              <div className="ivy-shop-toolbar">
                <div className="ivy-shop-count">
                  {loading ? 'Đang tải…' : `${meta.total} sản phẩm`}
                </div>
                <label className="ivy-sort-box">
                  <span>Sắp xếp:</span>
                  <select className="form-select form-select-sm" value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}>
                    <option value="newest">Mới nhất</option>
                    <option value="price_asc">Giá: Thấp đến Cao</option>
                    <option value="price_desc">Giá: Cao đến Thấp</option>
                    <option value="name_asc">Tên A–Z</option>
                  </select>
                </label>
              </div>

              {error && <div className="alert alert-danger" role="alert">{error}</div>}

              {loading ? (
                <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải danh sách sản phẩm…</div>
              ) : !products.length ? (
                <div className="empty-state">
                  <i className="bi bi-search" />
                  <strong>Không tìm thấy sản phẩm phù hợp</strong>
                  <span>Hãy thử bỏ bớt bộ lọc hoặc tìm bằng từ khóa khác.</span>
                </div>
              ) : (
                <div className="ivy-product-grid ivy-shop-grid">
                  {products.map(product => (
                    <article key={product.MaSanPham} className="ivy-product-card">
                      <div className="ivy-product-media" onClick={() => onNavigatePage('product', { productId: product.MaSanPham })}>
                        <span className="ivy-product-tag">NEW</span>
                        {product.AnhDaiDien ? (
                          <img src={product.AnhDaiDien.DuongDan} alt={product.TenSanPham} loading="lazy" />
                        ) : (
                          <div className="ivy-product-placeholder"><i className="bi bi-image" /></div>
                        )}
                      </div>
                      <div className="ivy-product-info">
                        <div className="ivy-product-top-row">
                          <span>{product.DanhMuc?.TenDanhMuc || 'CLOTHES'}</span>
                          {product.MauSacs?.length > 0 && (
                            <span className="ivy-card-swatches">
                              {product.MauSacs.slice(0, 4).map(c => (
                                <span
                                  key={c.MaMau}
                                  className="ivy-card-swatch"
                                  title={c.TenMau}
                                  style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(c.MaHex || '') ? c.MaHex : '#cccccc' }}
                                />
                              ))}
                            </span>
                          )}
                        </div>
                        <h3 className="ivy-product-name" onClick={() => onNavigatePage('product', { productId: product.MaSanPham })}>
                          {product.TenSanPham}
                        </h3>
                        <div className="ivy-product-bottom-row">
                          <span className="ivy-product-price">{formatPriceRange(product.GiaMin, product.GiaMax)}</span>
                          <button
                            type="button"
                            className="ivy-quick-bag"
                            title="Xem chi tiết"
                            aria-label={`Xem ${product.TenSanPham}`}
                            onClick={() => onNavigatePage('product', { productId: product.MaSanPham })}
                          >
                            <i className="bi bi-bag-plus" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {meta.totalPages > 1 && (
                <nav className="ivy-pagination" aria-label="Phân trang sản phẩm">
                  <button type="button" className="ivy-btn-outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Trang trước</button>
                  <span>Trang {page} / {meta.totalPages}</span>
                  <button type="button" className="ivy-btn-outline" disabled={page >= meta.totalPages} onClick={() => setPage(p => p + 1)}>Trang sau</button>
                </nav>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
