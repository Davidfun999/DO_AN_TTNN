import { useEffect, useMemo, useState } from 'react';
import { addToCart, getStoreProductDetail } from '@customer/services/customerApi';
import StoreHeader from '@customer/components/StoreHeader';
import '@customer/assets/styles/storefront.css';

function formatMoney(value) {
  if (value == null) return 'Liên hệ';
  return `${BigInt(value).toLocaleString('vi-VN')}đ`;
}

function formatPriceRange(min, max) {
  if (min == null) return 'Liên hệ';
  if (max == null || min === max) return formatMoney(min);
  return `${formatMoney(min)} – ${formatMoney(max)}`;
}

export default function StoreProductPage({ productId, currentUser, token, cartCount, onCartSync, onNavigatePage }) {
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedColorId, setSelectedColorId] = useState(null);
  const [selectedSizeId, setSelectedSizeId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setActionNotice('');
    setQuantity(1);
    getStoreProductDetail(productId, controller.signal)
      .then(data => {
        setProduct(data);
        const firstVariant = data.BienThes?.[0] || null;
        setSelectedColorId(firstVariant ? firstVariant.MaMau : null);
        setSelectedSizeId(firstVariant ? firstVariant.MaKichCo : null);
        setSelectedImage(firstVariant?.AnhSanPham?.DuongDan || data.Anhs?.[0]?.DuongDan || '');
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [productId]);

  const variants = product?.BienThes || [];

  const uniqueColors = useMemo(() => {
    const map = new Map();
    for (const v of variants) {
      if (v.MauSac && !map.has(v.MaMau)) map.set(v.MaMau, v.MauSac);
    }
    return [...map.values()];
  }, [variants]);

  const uniqueSizes = useMemo(() => {
    const map = new Map();
    for (const v of variants) {
      if (v.KichCo && !map.has(v.MaKichCo)) map.set(v.MaKichCo, v.KichCo);
    }
    return [...map.values()].sort((a, b) => (a.ThuTu - b.ThuTu) || (a.MaKichCo - b.MaKichCo));
  }, [variants]);

  const selectedVariant = useMemo(
    () => variants.find(v => v.MaMau === selectedColorId && v.MaKichCo === selectedSizeId) || null,
    [variants, selectedColorId, selectedSizeId],
  );

  function handleSelectColor(colorId) {
    setSelectedColorId(colorId);
    setActionNotice('');
    const forColor = variants.filter(v => v.MaMau === colorId);
    const keepSize = forColor.find(v => v.MaKichCo === selectedSizeId);
    const nextVariant = keepSize || forColor[0] || null;
    if (nextVariant) {
      setSelectedSizeId(nextVariant.MaKichCo);
      if (nextVariant.AnhSanPham?.DuongDan) setSelectedImage(nextVariant.AnhSanPham.DuongDan);
    }
  }

  function handleSelectSize(sizeId) {
    setSelectedSizeId(sizeId);
    setActionNotice('');
    const matched = variants.find(v => v.MaMau === selectedColorId && v.MaKichCo === sizeId)
      || variants.find(v => v.MaKichCo === sizeId);
    if (matched) {
      if (matched.MaMau !== selectedColorId) setSelectedColorId(matched.MaMau);
      if (matched.AnhSanPham?.DuongDan) setSelectedImage(matched.AnhSanPham.DuongDan);
    }
  }

  async function handleCartAction(mode) {
    setActionNotice('');
    setActionError('');
    if (!variants.length) {
      setActionError('Sản phẩm hiện chưa có phiên bản mở bán.');
      return;
    }
    if (!selectedVariant) {
      setActionError('Vui lòng chọn đầy đủ màu sắc và kích cỡ.');
      return;
    }
    if (selectedVariant.SoLuongTon <= 0) {
      setActionError('Phiên bản này tạm hết hàng. Bạn có thể chọn màu hoặc kích cỡ khác.');
      return;
    }
    setAdding(true);
    try {
      const updatedCart = await addToCart({ MaBienThe: selectedVariant.MaBienThe, SoLuong: quantity }, token);
      onCartSync?.(updatedCart);
      if (mode === 'buy') {
        onNavigatePage('cart');
      } else {
        setActionNotice(`Đã thêm ${quantity} × ${product.TenSanPham} (${selectedVariant.MauSac?.TenMau} / ${selectedVariant.KichCo?.TenKichCo}) vào giỏ hàng.`);
      }
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setAdding(false);
    }
  }

  const maxQty = selectedVariant && selectedVariant.SoLuongTon > 0 ? selectedVariant.SoLuongTon : 1;

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount} />

      <main className="ivy-main">
        <div className="ivy-container ivy-detail-wrap">
          <nav className="ivy-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigatePage('home')}>Trang chủ</button>
            <span>/</span>
            <button type="button" onClick={() => onNavigatePage('shop', product?.MaDanhMuc ? { categoryId: product.MaDanhMuc } : {})}>
              {product?.DanhMuc?.TenDanhMuc || 'Sản phẩm'}
            </button>
            {product && (
              <>
                <span>/</span>
                <strong>{product.TenSanPham}</strong>
              </>
            )}
          </nav>

          {loading ? (
            <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải thông tin sản phẩm…</div>
          ) : error ? (
            <div className="guard-card mx-auto my-5">
              <h1>Không tìm thấy sản phẩm</h1>
              <p>{error}</p>
              <div className="guard-actions">
                <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('shop')}>Quay lại cửa hàng</button>
                <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('home')}>VỀ TRANG CHỦ</button>
              </div>
            </div>
          ) : product && (
            <>
              <div className="ivy-detail-grid">
                <div className="ivy-gallery">
                  <div className="ivy-gallery-thumbs">
                    {(product.Anhs || []).map((img, idx) => (
                      <button
                        key={img.MaAnhSanPham}
                        type="button"
                        className={`ivy-thumb-btn ${selectedImage === img.DuongDan ? 'active' : ''}`}
                        onClick={() => setSelectedImage(img.DuongDan)}
                      >
                        <img src={img.DuongDan} alt={`${product.TenSanPham} ảnh ${idx + 1}`} />
                      </button>
                    ))}
                  </div>
                  <div className="ivy-gallery-main">
                    {selectedImage ? (
                      <img src={selectedImage} alt={product.TenSanPham} />
                    ) : (
                      <div className="ivy-product-placeholder"><i className="bi bi-image" /></div>
                    )}
                  </div>
                </div>

                <div className="ivy-detail-info">
                  <h1 className="ivy-detail-title">{product.TenSanPham}</h1>
                  <div className="ivy-detail-meta">
                    <span>SKU: <strong>{selectedVariant?.SKU || product.MaHang}</strong></span>
                    {product.DanhMuc && <span>Danh mục: <strong>{product.DanhMuc.TenDanhMuc}</strong></span>}
                  </div>

                  <div className="ivy-detail-price">
                    {selectedVariant ? formatMoney(selectedVariant.GiaBan) : formatPriceRange(product.GiaMin, product.GiaMax)}
                  </div>

                  {uniqueColors.length > 0 && (
                    <div className="ivy-option-group">
                      <div className="ivy-option-label">
                        Màu sắc: <strong>{uniqueColors.find(c => c.MaMau === selectedColorId)?.TenMau || 'Chọn màu'}</strong>
                      </div>
                      <div className="ivy-color-list">
                        {uniqueColors.map(color => (
                          <button
                            key={color.MaMau}
                            type="button"
                            className={`ivy-color-chip ${selectedColorId === color.MaMau ? 'active' : ''}`}
                            title={color.TenMau}
                            onClick={() => handleSelectColor(color.MaMau)}
                          >
                            <span className="ivy-color-dot" style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(color.MaHex || '') ? color.MaHex : '#cccccc' }} />
                            <span>{color.TenMau}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {uniqueSizes.length > 0 && (
                    <div className="ivy-option-group">
                      <div className="ivy-option-label">
                        Kích cỡ: <strong>{uniqueSizes.find(s => s.MaKichCo === selectedSizeId)?.TenKichCo || 'Chọn cỡ'}</strong>
                      </div>
                      <div className="ivy-size-list">
                        {uniqueSizes.map(size => {
                          const existsForColor = selectedColorId == null || variants.some(v => v.MaMau === selectedColorId && v.MaKichCo === size.MaKichCo);
                          return (
                            <button
                              key={size.MaKichCo}
                              type="button"
                              className={`ivy-size-btn ${selectedSizeId === size.MaKichCo ? 'active' : ''} ${!existsForColor ? 'muted' : ''}`}
                              onClick={() => handleSelectSize(size.MaKichCo)}
                            >
                              {size.TenKichCo}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="ivy-stock-line">
                    {!variants.length ? (
                      <span className="text-muted">Chưa có phiên bản mở bán cho sản phẩm này.</span>
                    ) : !selectedVariant ? (
                      <span className="text-warning">Tổ hợp màu và kích cỡ này không có sẵn.</span>
                    ) : selectedVariant.SoLuongTon > 0 ? (
                      <span className="text-success"><i className="bi bi-check-circle me-1" />Còn {selectedVariant.SoLuongTon} sản phẩm</span>
                    ) : (
                      <span className="text-danger"><i className="bi bi-x-circle me-1" />Tạm hết hàng</span>
                    )}
                  </div>

                  <div className="ivy-qty-row">
                    <span>Số lượng</span>
                    <div className="ivy-qty-box">
                      <button type="button" aria-label="Giảm số lượng" onClick={() => setQuantity(q => Math.max(1, q - 1))}>−</button>
                      <span>{quantity}</span>
                      <button type="button" aria-label="Tăng số lượng" onClick={() => setQuantity(q => Math.min(maxQty, q + 1))}>+</button>
                    </div>
                  </div>

                  <div className="ivy-detail-actions">
                    <button type="button" className="ivy-btn-dark" disabled={adding} onClick={() => handleCartAction('cart')}>
                      {adding ? 'ĐANG THÊM…' : 'THÊM VÀO GIỎ'}
                    </button>
                    <button type="button" className="ivy-btn-outline" disabled={adding} onClick={() => handleCartAction('buy')}>
                      MUA HÀNG
                    </button>
                  </div>

                  {actionError && <div className="alert alert-danger mt-3 py-2 small" role="alert">{actionError}</div>}
                  {actionNotice && (
                    <div className="alert alert-success mt-3 py-2 small d-flex align-items-center justify-content-between gap-2" role="status">
                      <span>{actionNotice}</span>
                      <button type="button" className="btn btn-sm btn-outline-success text-nowrap" onClick={() => onNavigatePage('cart')}>
                        Xem giỏ hàng
                      </button>
                    </div>
                  )}

                  <div className="ivy-detail-desc">
                    <h2>GIỚI THIỆU SẢN PHẨM</h2>
                    <p>{product.MoTa || 'Chưa có mô tả chi tiết cho sản phẩm này.'}</p>
                  </div>
                </div>
              </div>

              {product.SanPhamLienQuan?.length > 0 && (
                <section className="ivy-related-section">
                  <h2 className="ivy-section-title">SẢN PHẨM TƯƠNG TỰ</h2>
                  <div className="ivy-product-grid">
                    {product.SanPhamLienQuan.map(item => (
                      <article key={item.MaSanPham} className="ivy-product-card">
                        <div className="ivy-product-media" onClick={() => onNavigatePage('product', { productId: item.MaSanPham })}>
                          {item.AnhDaiDien ? (
                            <img src={item.AnhDaiDien.DuongDan} alt={item.TenSanPham} loading="lazy" />
                          ) : (
                            <div className="ivy-product-placeholder"><i className="bi bi-image" /></div>
                          )}
                        </div>
                        <div className="ivy-product-info">
                          <h3 className="ivy-product-name" onClick={() => onNavigatePage('product', { productId: item.MaSanPham })}>
                            {item.TenSanPham}
                          </h3>
                          <div className="ivy-product-price">{formatPriceRange(item.GiaMin, item.GiaMax)}</div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
