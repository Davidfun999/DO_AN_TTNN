import { useEffect, useState } from 'react';
import { clearCart, getCart, removeCartItem, updateCartItem } from '@customer/services/customerApi';
import StoreHeader from '@customer/components/StoreHeader';
import '@customer/assets/styles/storefront.css';

function formatMoney(value) {
  return `${BigInt(value || 0).toLocaleString('vi-VN')}đ`;
}

export default function CartPage({ currentUser, token, cartCount, onCartSync, onNavigatePage }) {
  const [cart, setCart] = useState({ MaGioHang: null, TongSoLuong: 0, TongTienHang: '0', items: [] });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getCart(token, controller.signal)
      .then(data => {
        setCart(data);
        onCartSync?.(data);
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [token]);

  async function handleQuantity(item, nextQty) {
    setError('');
    setNotice('');
    setBusyId(item.MaBienThe);
    try {
      const updated = nextQty <= 0
        ? await removeCartItem(item.MaBienThe, token)
        : await updateCartItem(item.MaBienThe, nextQty, token);
      setCart(updated);
      onCartSync?.(updated);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(variantId) {
    setError('');
    setNotice('');
    setBusyId(variantId);
    try {
      const updated = await removeCartItem(variantId, token);
      setCart(updated);
      onCartSync?.(updated);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleClear() {
    setError('');
    setNotice('');
    setBusyId('ALL');
    try {
      const updated = await clearCart(token);
      setCart(updated);
      onCartSync?.(updated);
      setNotice('Đã xóa toàn bộ sản phẩm khỏi giỏ hàng.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount ?? cart.TongSoLuong} />

      <main className="ivy-main">
        <div className="ivy-container ivy-cart-wrap">
          <nav className="ivy-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigatePage('home')}>Trang chủ</button>
            <span>/</span>
            <strong>Giỏ hàng của bạn</strong>
          </nav>

          <h1 className="ivy-cart-heading">
            Giỏ hàng của bạn <span>({cart.TongSoLuong} sản phẩm)</span>
          </h1>

          {notice && <div className="alert alert-success" role="status">{notice}</div>}
          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          {loading ? (
            <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải giỏ hàng…</div>
          ) : !cart.items.length ? (
            <div className="ivy-cart-empty">
              <i className="bi bi-bag" />
              <h2>Giỏ hàng của bạn đang trống</h2>
              <p>Hãy khám phá bộ sưu tập mới nhất và chọn sản phẩm yêu thích của bạn.</p>
              <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('shop')}>
                TIẾP TỤC MUA SẮM
              </button>
            </div>
          ) : (
            <div className="ivy-cart-layout">
              <section className="ivy-cart-items">
                <div className="ivy-cart-table-head">
                  <span>SẢN PHẨM</span>
                  <span>ĐƠN GIÁ</span>
                  <span>SỐ LƯỢNG</span>
                  <span>TỔNG TIỀN</span>
                  <span />
                </div>

                {cart.items.map(item => {
                  const isBusy = busyId === item.MaBienThe || busyId === 'ALL';
                  const outOfStock = !item.DangBan || item.SanPham?.TrangThai !== 'DANG_BAN' || item.SoLuongTon <= 0;
                  return (
                    <article key={item.MaBienThe} className="ivy-cart-row">
                      <div className="ivy-cart-product">
                        <div
                          className="ivy-cart-thumb"
                          onClick={() => item.SanPham && onNavigatePage('product', { productId: item.SanPham.MaSanPham })}
                        >
                          {item.AnhSanPham ? (
                            <img src={item.AnhSanPham.DuongDan} alt={item.SanPham?.TenSanPham || item.SKU} />
                          ) : (
                            <div className="ivy-product-placeholder"><i className="bi bi-image" /></div>
                          )}
                        </div>
                        <div className="ivy-cart-product-info">
                          <h3 onClick={() => item.SanPham && onNavigatePage('product', { productId: item.SanPham.MaSanPham })}>
                            {item.SanPham?.TenSanPham || item.SKU}
                          </h3>
                          <div className="ivy-cart-attrs">
                            {item.MauSac && <span>Màu sắc: <strong>{item.MauSac.TenMau}</strong></span>}
                            {item.KichCo && <span>Size: <strong>{item.KichCo.TenKichCo}</strong></span>}
                          </div>
                          <div className="ivy-cart-sku">SKU: {item.SKU} · Còn {item.SoLuongTon} sp</div>
                          {outOfStock && <div className="text-danger small fw-semibold mt-1">Sản phẩm tạm hết hàng hoặc ngừng bán</div>}
                        </div>
                      </div>

                      <div className="ivy-cart-unit-price">{formatMoney(item.GiaBan)}</div>

                      <div className="ivy-cart-qty">
                        <div className="ivy-qty-box ivy-qty-box-sm">
                          <button type="button" disabled={isBusy} aria-label="Giảm số lượng" onClick={() => handleQuantity(item, item.SoLuong - 1)}>−</button>
                          <span>{item.SoLuong}</span>
                          <button type="button" disabled={isBusy || item.SoLuong >= item.SoLuongTon} aria-label="Tăng số lượng" onClick={() => handleQuantity(item, item.SoLuong + 1)}>+</button>
                        </div>
                      </div>

                      <div className="ivy-cart-line-total">{formatMoney(item.ThanhTien)}</div>

                      <div className="ivy-cart-remove">
                        <button type="button" className="ivy-icon-btn" disabled={isBusy} title="Xóa khỏi giỏ" aria-label="Xóa sản phẩm" onClick={() => handleRemove(item.MaBienThe)}>
                          <i className="bi bi-trash3" />
                        </button>
                      </div>
                    </article>
                  );
                })}

                <div className="ivy-cart-footer-actions">
                  <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('shop')}>
                    <i className="bi bi-arrow-left me-2" />Tiếp tục mua sắm
                  </button>
                  <button type="button" className="ivy-text-link text-danger" disabled={busyId === 'ALL'} onClick={handleClear}>
                    Xóa toàn bộ giỏ hàng
                  </button>
                </div>
              </section>

              <aside className="ivy-cart-summary">
                <h2>Tổng tiền giỏ hàng</h2>
                <div className="ivy-summary-row">
                  <span>Tổng sản phẩm</span>
                  <strong>{cart.TongSoLuong}</strong>
                </div>
                <div className="ivy-summary-row">
                  <span>Tổng tiền hàng</span>
                  <strong>{formatMoney(cart.TongTienHang)}</strong>
                </div>
                <div className="ivy-summary-row ivy-summary-total">
                  <span>Thành tiền</span>
                  <strong>{formatMoney(cart.TongTienHang)}</strong>
                </div>
                <div className="ivy-summary-row">
                  <span>Tạm tính</span>
                  <strong>{formatMoney(cart.TongTienHang)}</strong>
                </div>

                <p className="ivy-summary-note">
                  <i className="bi bi-info-circle me-1" />
                  Phí vận chuyển và mã giảm giá sẽ được tính ở bước đặt hàng.
                </p>

                <button
                  type="button"
                  className="ivy-btn-dark w-100"
                  onClick={() => {
                    if (!currentUser) {
                      onNavigatePage('login');
                      return;
                    }
                    onNavigatePage('checkout');
                  }}
                >
                  ĐẶT HÀNG
                </button>

                {!currentUser && (
                  <button type="button" className="ivy-btn-outline w-100 mt-2" onClick={() => onNavigatePage('login')}>
                    Đăng nhập để đặt hàng
                  </button>
                )}
              </aside>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
