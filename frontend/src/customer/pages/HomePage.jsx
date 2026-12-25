import { useEffect, useState } from 'react';
import { getStoreHome } from '@customer/services/customerApi';
import StoreHeader from '@customer/components/StoreHeader';
import '@customer/assets/styles/storefront.css';

const HERO_SLIDES = [
  {
    image: '/banners/hero-1.jpg',
    eyebrow: 'SENORA',
    bigNumber: '50',
    unitTop: '%',
    unitBottom: 'OFF',
    subtitle: 'SPECIAL PRICE',
    badge: 'TỪ NGÀY 01/12/2026',
    theme: 'crimson',
  },
  {
    image: '/banners/hero-2.jpg',
    eyebrow: 'NEW COLLECTION',
    bigNumber: '26',
    unitTop: 'FW',
    unitBottom: 'LOOK',
    subtitle: 'AUTUMN · WINTER',
    badge: 'BỘ SƯU TẬP MỚI NHẤT',
    theme: 'noir',
  },
];

function formatPrice(min, max) {
  if (min == null) return 'Liên hệ';
  const minText = `${BigInt(min).toLocaleString('vi-VN')}đ`;
  if (max == null || min === max) return minText;
  return `${minText} – ${BigInt(max).toLocaleString('vi-VN')}đ`;
}

export default function HomePage({ currentUser, cartCount = 0, onNavigatePage }) {
  const [data, setData] = useState({ categories: [], featuredProducts: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [slideIndex, setSlideIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState('ALL');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getStoreHome(controller.signal)
      .then(result => {
        setData(result || { categories: [], featuredProducts: [] });
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const slide = HERO_SLIDES[slideIndex];
  const prevSlide = () => setSlideIndex(i => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const nextSlide = () => setSlideIndex(i => (i + 1) % HERO_SLIDES.length);

  const tabs = [
    { id: 'ALL', label: 'CLOTHES moda' },
    ...data.categories.slice(0, 5).map(cat => ({ id: String(cat.MaDanhMuc), label: cat.TenDanhMuc })),
  ];

  const visibleProducts = activeCategory === 'ALL'
    ? data.featuredProducts
    : data.featuredProducts.filter(p => String(p.MaDanhMuc) === activeCategory);

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount} />

      <main className="ivy-main">
        <section className="ivy-hero-wrap">
          <div className="ivy-container">
            <div className={`ivy-hero ivy-hero-${slide.theme}`}>
              <img className="ivy-hero-bg" src={slide.image} alt={slide.eyebrow} />
              <div className="ivy-hero-overlay">
                <div className="ivy-hero-copy">
                  <div className="ivy-hero-eyebrow">{slide.eyebrow}</div>
                  <div className="ivy-hero-figure">
                    <span className="ivy-hero-num">{slide.bigNumber}</span>
                    <span className="ivy-hero-unit">
                      <strong>{slide.unitTop}</strong>
                      <small>{slide.unitBottom}</small>
                    </span>
                  </div>
                  <div className="ivy-hero-sub">{slide.subtitle}</div>
                  <button type="button" className="ivy-hero-badge" onClick={() => onNavigatePage('shop')}>
                    {slide.badge}
                  </button>
                </div>
              </div>

              <button type="button" className="ivy-hero-arrow ivy-hero-prev" aria-label="Banner trước" onClick={prevSlide}>
                <i className="bi bi-arrow-left" />
              </button>
              <button type="button" className="ivy-hero-arrow ivy-hero-next" aria-label="Banner tiếp theo" onClick={nextSlide}>
                <i className="bi bi-arrow-right" />
              </button>

              <div className="ivy-hero-dots" role="tablist" aria-label="Chọn banner">
                {HERO_SLIDES.map((item, idx) => (
                  <button
                    key={item.eyebrow}
                    type="button"
                    className={`ivy-hero-dot ${idx === slideIndex ? 'active' : ''}`}
                    aria-label={`Banner ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="ivy-arrival-section">
          <div className="ivy-container">
            <h1 className="ivy-section-title">NEW ARRIVAL</h1>

            <div className="ivy-tabs" role="tablist">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === tab.id}
                  className={`ivy-tab ${activeCategory === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {error && <div className="alert alert-danger mt-4" role="alert">{error}</div>}

            {loading ? (
              <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải sản phẩm…</div>
            ) : !visibleProducts.length ? (
              <div className="empty-state">
                <i className="bi bi-bag" />
                <strong>Chưa có sản phẩm trong mục này</strong>
                <span>Hãy chọn danh mục khác hoặc quay lại sau.</span>
              </div>
            ) : (
              <div className="ivy-product-grid">
                {visibleProducts.map(product => (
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
                        <span className="ivy-product-cat-label">{product.DanhMuc?.TenDanhMuc || 'CLOTHES'}</span>
                        <span className="ivy-product-variants">{product.SoBienThe} phiên bản</span>
                      </div>
                      <h2 className="ivy-product-name" onClick={() => onNavigatePage('product', { productId: product.MaSanPham })}>
                        {product.TenSanPham}
                      </h2>
                      <div className="ivy-product-bottom-row">
                        <span className="ivy-product-price">{formatPrice(product.GiaMin, product.GiaMax)}</span>
                        <button
                          type="button"
                          className="ivy-quick-bag"
                          title="Xem sản phẩm"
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

            <div className="ivy-center-cta">
              <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('shop')}>
                Xem tất cả
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="ivy-footer">
        <div className="ivy-container ivy-footer-inner">
          <div className="ivy-footer-brand">
            <span className="ivy-logo-main">CLOTHES</span>
            <span className="ivy-logo-sub">moda</span>
            <p>Hệ thống thời trang trực tuyến · Hotline: 0246 662 3434</p>
          </div>
          <div className="ivy-footer-links">
            <button type="button" onClick={() => onNavigatePage('shop')}>Sản phẩm</button>
            <button type="button" onClick={() => onNavigatePage('cart')}>Giỏ hàng</button>
            <button type="button" onClick={() => onNavigatePage(currentUser ? 'orders' : 'login')}>Đơn hàng</button>
            <button type="button" onClick={() => onNavigatePage(currentUser ? 'account' : 'login')}>Tài khoản</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
