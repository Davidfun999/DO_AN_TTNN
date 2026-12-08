import { useEffect, useState } from 'react';
import { cancelOrder, listOrders } from './api';
import StoreHeader from './StoreHeader';
import './storefront.css';

const STATUS_META = {
  CHO_XAC_NHAN: { label: 'Chờ xác nhận', cls: 'ivy-status-pending' },
  DA_XAC_NHAN: { label: 'Đã xác nhận', cls: 'ivy-status-info' },
  DANG_CHUAN_BI: { label: 'Đang chuẩn bị', cls: 'ivy-status-info' },
  DANG_GIAO: { label: 'Đang giao hàng', cls: 'ivy-status-info' },
  DA_GIAO: { label: 'Đã giao', cls: 'ivy-status-done' },
  HOAN_THANH: { label: 'Hoàn thành', cls: 'ivy-status-done' },
  DA_HUY: { label: 'Đã hủy', cls: 'ivy-status-cancel' },
};

const TABS = [
  ['', 'Tất cả'],
  ['CHO_XAC_NHAN', 'Chờ xác nhận'],
  ['DA_XAC_NHAN', 'Đã xác nhận'],
  ['DANG_GIAO', 'Đang giao'],
  ['HOAN_THANH', 'Hoàn thành'],
  ['DA_HUY', 'Đã hủy'],
];

function formatMoney(value) {
  return `${BigInt(value || 0).toLocaleString('vi-VN')}đ`;
}

export default function OrdersPage({ initialParams = {}, currentUser, token, cartCount, onNavigatePage }) {
  const [statusFilter, setStatusFilter] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    initialParams.created ? `Đặt hàng thành công! Mã đơn hàng của bạn là ${initialParams.created}.` : '',
  );
  const [expandedId, setExpandedId] = useState(null);
  const [cancelingId, setCancelingId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  function loadOrders(signal) {
    setLoading(true);
    setError('');
    listOrders({ ...(statusFilter ? { TrangThai: statusFilter } : {}), limit: 20 }, token, signal)
      .then(result => {
        setOrders(result.data || []);
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
  }

  useEffect(() => {
    const controller = new AbortController();
    loadOrders(controller.signal);
    return () => controller.abort();
  }, [statusFilter, token]);

  async function handleConfirmCancel(orderId) {
    if (!cancelReason.trim()) {
      setError('Vui lòng nhập lý do hủy đơn hàng.');
      return;
    }
    setBusyId(orderId);
    setError('');
    setNotice('');
    try {
      const updated = await cancelOrder(orderId, cancelReason.trim(), token);
      setOrders(prev => prev.map(o => (o.MaDonHang === orderId ? updated : o)));
      setCancelingId(null);
      setCancelReason('');
      setNotice(updated.TrangThai === 'DA_HUY'
        ? `Đã hủy đơn hàng ${updated.SoDon} và hoàn lại số lượng tồn kho.`
        : `Đã gửi yêu cầu hủy cho đơn hàng ${updated.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} onNavigatePage={onNavigatePage} cartCount={cartCount} />

      <main className="ivy-main">
        <div className="ivy-container ivy-cart-wrap">
          <nav className="ivy-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={() => onNavigatePage('home')}>Trang chủ</button>
            <span>/</span>
            <strong>Đơn hàng của tôi</strong>
          </nav>

          <h1 className="ivy-cart-heading">Đơn hàng của tôi</h1>

          <div className="ivy-tabs ivy-order-tabs" role="tablist">
            {TABS.map(([code, label]) => (
              <button
                key={code || 'ALL'}
                type="button"
                role="tab"
                aria-selected={statusFilter === code}
                className={`ivy-tab ${statusFilter === code ? 'active' : ''}`}
                onClick={() => setStatusFilter(code)}
              >
                {label}
              </button>
            ))}
          </div>

          {notice && <div className="alert alert-success" role="status">{notice}</div>}
          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          {loading ? (
            <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải danh sách đơn hàng…</div>
          ) : !orders.length ? (
            <div className="ivy-cart-empty">
              <i className="bi bi-receipt" />
              <h2>Chưa có đơn hàng nào</h2>
              <p>Các đơn hàng bạn đặt sẽ hiển thị đầy đủ tại đây.</p>
              <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('shop')}>MUA SẮM NGAY</button>
            </div>
          ) : (
            <div className="ivy-order-list">
              {orders.map(order => {
                const statusInfo = STATUS_META[order.TrangThai] || { label: order.TrangThai, cls: 'ivy-status-info' };
                const canCancel = ['CHO_XAC_NHAN', 'DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(order.TrangThai);
                const pendingCancel = order.YeuCauHuyDons?.some(r => r.TrangThai === 'CHO_XU_LY');
                const expanded = expandedId === order.MaDonHang;

                return (
                  <article key={order.MaDonHang} className="ivy-order-card">
                    <div className="ivy-order-head">
                      <div>
                        <strong>Mã đơn: {order.SoDon}</strong>
                        <span className="ivy-order-date">
                          Ngày đặt: {new Date(order.NgayTao).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <span className={`ivy-order-badge ${statusInfo.cls}`}>{statusInfo.label}</span>
                    </div>

                    <div className="ivy-order-items">
                      {(order.ChiTiets || []).map(item => (
                        <div key={item.MaCTDonHang} className="ivy-order-item">
                          <div className="ivy-order-thumb">
                            {item.BienThe?.AnhSanPham ? (
                              <img src={item.BienThe.AnhSanPham.DuongDan} alt={item.TenSanPhamChupLai} />
                            ) : (
                              <div className="ivy-product-placeholder"><i className="bi bi-image" /></div>
                            )}
                          </div>
                          <div className="ivy-order-item-info">
                            <strong>{item.TenSanPhamChupLai}</strong>
                            <small>
                              Màu: {item.MauChupLai} · Size: {item.KichCoChupLai} · SL: {item.SoLuong}
                            </small>
                          </div>
                          <div className="ivy-order-item-price">{formatMoney(BigInt(item.DonGia) * BigInt(item.SoLuong))}</div>
                        </div>
                      ))}
                    </div>

                    <div className="ivy-order-foot">
                      <div className="ivy-order-shipping">
                        <div><strong>Người nhận:</strong> {order.TenNguoiNhan} ({order.SoDienThoaiNhan})</div>
                        <div><strong>Địa chỉ:</strong> {order.DiaChiGiaoHang}</div>
                        <div><strong>Thanh toán:</strong> {order.PhuongThuc === 'COD' ? 'Thanh toán khi nhận hàng (COD)' : 'Chuyển khoản ngân hàng'}</div>
                      </div>
                      <div className="ivy-order-total-box">
                        <div>Tổng thanh toán: <strong>{formatMoney(order.TongThanhToan)}</strong></div>
                        <div className="ivy-order-actions">
                          <button type="button" className="btn btn-light btn-sm" onClick={() => setExpandedId(expanded ? null : order.MaDonHang)}>
                            {expanded ? 'Ẩn lịch sử' : 'Xem lịch sử'}
                          </button>
                          {canCancel && !pendingCancel && (
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => { setCancelingId(order.MaDonHang); setCancelReason(''); setError(''); }}
                            >
                              {order.TrangThai === 'CHO_XAC_NHAN' ? 'Hủy đơn hàng' : 'Yêu cầu hủy'}
                            </button>
                          )}
                          {pendingCancel && <span className="badge text-bg-warning">Đang chờ duyệt hủy</span>}
                        </div>
                      </div>
                    </div>

                    {cancelingId === order.MaDonHang && (
                      <div className="ivy-cancel-box">
                        <label htmlFor={`cancel-reason-${order.MaDonHang}`} className="form-label small fw-semibold">
                          Lý do hủy đơn hàng
                        </label>
                        <div className="d-flex gap-2">
                          <input
                            id={`cancel-reason-${order.MaDonHang}`}
                            className="ivy-input ivy-input-sm"
                            placeholder="Nhập lý do hủy đơn…"
                            value={cancelReason}
                            onChange={e => setCancelReason(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-danger btn-sm text-nowrap"
                            disabled={busyId === order.MaDonHang}
                            onClick={() => handleConfirmCancel(order.MaDonHang)}
                          >
                            {busyId === order.MaDonHang ? 'Đang xử lý…' : 'Xác nhận hủy'}
                          </button>
                          <button type="button" className="btn btn-light btn-sm" onClick={() => setCancelingId(null)}>Đóng</button>
                        </div>
                      </div>
                    )}

                    {expanded && (
                      <div className="ivy-order-history">
                        <h4>Lịch sử trạng thái</h4>
                        <ul>
                          {(order.LichSus || []).map(h => (
                            <li key={h.MaLichSu}>
                              <strong>{STATUS_META[h.TrangThaiMoi]?.label || h.TrangThaiMoi}</strong>
                              <span> — {h.GhiChu || 'Cập nhật trạng thái'}</span>
                              <small> ({new Date(h.NgayTao).toLocaleString('vi-VN')})</small>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
