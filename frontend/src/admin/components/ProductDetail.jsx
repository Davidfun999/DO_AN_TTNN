import { useEffect, useState } from 'react';
import { getRecord } from '@admin/services/adminApi';
import StockStatus from '@admin/components/StockStatus';

function ProductImage({ image, name }) {
  const [failed, setFailed] = useState(false);
  const path = image.DuongDan?.trim() || '';
  // Image locations may be web URLs or paths served by the frontend's origin.
  const allowed = /^(https?:\/\/|\/(?!\/))/i.test(path) && !path.includes('\\');
  return <figure className="detail-image">
    {allowed && !failed
      ? <img src={path} alt={`${name} · Ảnh #${image.MaAnhSanPham}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      : <div className="image-unavailable"><i className="bi bi-image" /><span>Không tải được ảnh</span></div>}
    <figcaption>Ảnh #{image.MaAnhSanPham}{!image.DangSuDung && ' · Ngừng sử dụng'}</figcaption>
  </figure>;
}

function dateLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN');
}

export default function ProductDetail({ id, onBrowseCategory, onManage }) {
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setProduct(null);
    getRecord('products', id, controller.signal)
      .then(result => { if (!controller.signal.aborted) setProduct(result.data); })
      .catch(failure => {
        if (!controller.signal.aborted) setError(failure.status === 404 ? 'Sản phẩm không còn tồn tại. Hãy đóng cửa sổ và tải lại danh sách.' : failure.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, revision]);

  if (loading) return <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải chi tiết sản phẩm…</div>;
  if (error) return <div className="modal-body-custom"><div className="alert alert-danger" role="alert">{error}</div><button className="btn btn-outline-primary" onClick={() => setRevision(value => value + 1)}>Thử lại</button></div>;
  if (!product) return null;
  const images = [...(product.Anhs || [])].sort((a, b) => a.ThuTu - b.ThuTu || a.MaAnhSanPham - b.MaAnhSanPham);
  const variants = product.BienThes || [];

  return <div className="product-detail-body">
    <div className="detail-overview">
      <section aria-label="Hình ảnh sản phẩm" className="detail-gallery">
        {images.length ? images.map(image => <ProductImage key={`${image.MaAnhSanPham}-${image.DuongDan}`} image={image} name={product.TenSanPham} />)
          : <div className="image-unavailable"><i className="bi bi-image" /><span>Sản phẩm chưa có hình ảnh</span></div>}
      </section>
      <section className="detail-info" aria-label="Thông tin sản phẩm">
        <span className="eyebrow">SẢN PHẨM #{product.MaSanPham}</span>
        <h3>{product.TenSanPham}</h3>
        <span className={`status-badge ${product.TrangThai === 'DANG_BAN' ? 'status-live' : 'status-muted'}`}>{product.TrangThai === 'DANG_BAN' ? 'Đang bán' : 'Ngừng bán'}</span>
        <dl>
          <dt>Mã hàng</dt><dd>{product.MaHang}</dd>
          <dt>Mã hàng</dt><dd>{product.MaHang}</dd>
          <dt>Danh mục</dt><dd><button type="button" className="product-view-link" onClick={() => onBrowseCategory(product.MaDanhMuc)} title="Xem sản phẩm thuộc danh mục">{product.DanhMuc?.TenDanhMuc || `#${product.MaDanhMuc}`}</button></dd>
          <dt>Ngày tạo</dt><dd>{dateLabel(product.NgayTao)}</dd>
          <dt>Cập nhật</dt><dd>{dateLabel(product.NgayCapNhat)}</dd>
        </dl>
        <h4>Mô tả</h4><p className="detail-description">{product.MoTa || 'Chưa có mô tả.'}</p>
        <div className="scope-links"><button className="btn btn-outline-primary btn-sm" onClick={() => onManage('images', product.MaSanPham)}>Quản lý ảnh</button><button className="btn btn-outline-primary btn-sm" onClick={() => onManage('variants', product.MaSanPham)}>Quản lý biến thể</button></div>
      </section>
    </div>
    <section className="detail-variants" aria-label="Biến thể sản phẩm">
      <h3>Biến thể <span>({variants.length})</span></h3>
      {variants.length ? <div className="table-responsive"><table className="table align-middle"><thead><tr><th>SKU</th><th>Màu sắc</th><th>Kích cỡ</th><th>Giá bán</th><th>Tồn kho</th><th>Trạng thái</th></tr></thead><tbody>
        {variants.map(variant => <tr key={variant.MaBienThe}>
          <td>{variant.SKU}</td><td>{variant.MauSac?.TenMau || `#${variant.MaMau}`}</td><td>{variant.KichCo?.TenKichCo || `#${variant.MaKichCo}`}</td>
          <td className="detail-price">{BigInt(variant.GiaBan).toLocaleString('vi-VN')} ₫</td>
          <td><StockStatus quantity={variant.SoLuongTon} threshold={variant.NguongCanhBao} /></td>
          <td><span className={`status-badge ${variant.DangBan ? 'status-live' : 'status-muted'}`}>{variant.DangBan ? 'Đang bán' : 'Ngừng bán'}</span></td>
        </tr>)}
      </tbody></table></div> : <p className="field-hint">Chưa có biến thể. Chọn ảnh có sẵn, màu và kích cỡ để tạo biến thể với tồn kho ban đầu bằng 0.</p>}
    </section>
  </div>;
}
