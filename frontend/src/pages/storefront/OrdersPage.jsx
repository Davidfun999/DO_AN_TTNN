import { useEffect, useState } from 'react';
import { VietQR } from 'vietqr';
import { cancelOrder, getBankTransferConfig, getOrderTracking, listOrders } from '@/services/api';
import StoreHeader from '@/components/common/StoreHeader';
import '@/assets/styles/storefront.css';

const STATUS_META = {
  CHO_THANH_TOAN: { label: 'Chờ thanh toán', cls: 'ivy-status-pending' },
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
  ['CHO_THANH_TOAN', 'Chờ thanh toán'],
  ['CHO_XAC_NHAN', 'Chờ xác nhận'],
  ['DA_XAC_NHAN', 'Đã xác nhận'],
  ['DANG_GIAO', 'Đang giao'],
  ['HOAN_THANH', 'Hoàn thành'],
  ['DA_HUY', 'Đã hủy'],
];
const PAID_STATUSES = ['DA_XAC_NHAN', 'DANG_CHUAN_BI', 'DANG_GIAO', 'DA_GIAO', 'HOAN_THANH'];
const vietQrGenerator = new VietQR();

function formatMoney(value) {
  return `${BigInt(value || 0).toLocaleString('vi-VN')}đ`;
}

export async function createVietQrDataUrl(config, order) {
  if (!config?.configured || !order?.SoDon || !order?.TongThanhToan) return '';
  const result = await vietQrGenerator.genQRCodeBase64({
    bank: config.bankId,
    accountName: config.accountName,
    accountNumber: config.accountNumber,
    amount: String(order.TongThanhToan),
    memo: order.SoDon,
    media: 'png',
  });
  const dataUrl = result?.data?.data?.qrDataURL;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('Không tạo được mã QR chuyển khoản. Hãy kiểm tra cấu hình tài khoản ngân hàng.');
  }
  return dataUrl;
}

function BankTransferQr({ config, order }) {
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setQr('');
    setError('');
    createVietQrDataUrl(config, order)
      .then(dataUrl => { if (active) setQr(dataUrl); })
      .catch(failure => { if (active) setError(failure.message); });
    async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
    }
  }

  return () => { active = false; };
  }, [config.bankId, config.accountNumber, config.accountName, order.SoDon, order.TongThanhToan]);

  if (error) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (!qr) return <div className="loading-state" role="status">Đang tạo mã QR chuyển khoản…</div>;
  return <img src={qr} alt={`Mã QR chuyển khoản cho đơn ${order.SoDon}`} />;
}

export default function OrdersPage({ initialParams = {}, currentUser, token, cartCount, onNavigatePage }) {
  const [statusFilter, setStatusFilter] = useState('');
  const [orders, setOrders] = useState([]);
  const [bankTransfer, setBankTransfer] = useState({ configured: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => {
    if (initialParams.created) return `Đặt hàng thành công! Mã đơn hàng của bạn là ${initialParams.created}.`;
    return '';
  });
  const [expandedId, setExpandedId] = useState(null);
  const [trackingMap, setTrackingMap] = useState({});
  const [trackingLoadingId, setTrackingLoadingId] = useState(null);
  const [cancelingId, setCancelingId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getBankTransferConfig(controller.signal)
      .then(setBankTransfer)
      .catch(failure => {
        if (failure.name !== 'AbortError') setError(failure.message);
      });
    async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
    }
  }

  return () => controller.abort();
  }, []);

  function loadOrders(signal) {
    setLoading(true);
    setError('');
    listOrders({ ...(statusFilter ? { TrangThai: statusFilter } : {}), limit: 20 }, token, signal)
      .then(result => {
        const nextOrders = result.data || [];
        const createdOrder = nextOrders.find(order => order.SoDon === initialParams.created);
        if (createdOrder &&
            ['CHUYEN_KHOAN', 'SEPAY'].includes(createdOrder.PhuongThuc) &&
            PAID_STATUSES.includes(createdOrder.TrangThai)) {
          setNotice(`Đã nhận chuyển khoản cho đơn ${createdOrder.SoDon}; thanh toán được xác nhận tự động.`);
        }
        setOrders(nextOrders);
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
    async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
    }
  }

  return () => controller.abort();
  }, [initialParams.created, statusFilter, token]);

  useEffect(() => {
    const hasPendingBankTransfer = orders.some(order =>
      order.TrangThai === 'CHO_THANH_TOAN' && ['CHUYEN_KHOAN', 'SEPAY'].includes(order.PhuongThuc));
    if (!hasPendingBankTransfer) return undefined;

    const interval = setInterval(() => {
      listOrders({ ...(statusFilter ? { TrangThai: statusFilter } : {}), limit: 20 }, token)
        .then(result => {
          const refreshed = result.data || [];
          const paidOrder = orders.find(previous =>
            previous.TrangThai === 'CHO_THANH_TOAN' &&
            ['CHUYEN_KHOAN', 'SEPAY'].includes(previous.PhuongThuc) &&
            refreshed.some(next =>
              next.MaDonHang === previous.MaDonHang &&
              PAID_STATUSES.includes(next.TrangThai)));
          if (paidOrder) {
            setNotice(`Đã nhận chuyển khoản cho đơn ${paidOrder.SoDon}; thanh toán được xác nhận tự động.`);
          }
          setOrders(refreshed);
        })
        .catch(failure => setError(failure.message));
    }, 5000);
    async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
    }
  }

  return () => clearInterval(interval);
  }, [orders, statusFilter, token]);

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

  async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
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
                const canCancel = ['CHO_THANH_TOAN', 'CHO_XAC_NHAN', 'DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(order.TrangThai);
                const awaitingBankTransfer = order.TrangThai === 'CHO_THANH_TOAN' && ['CHUYEN_KHOAN', 'SEPAY'].includes(order.PhuongThuc);
                const pendingCancel = order.YeuCauHuyDons?.some(r => r.TrangThai === 'CHO_XU_LY');
                const expanded = expandedId === order.MaDonHang;

                async function handleLoadTracking(orderId) {
    setTrackingLoadingId(orderId);
    setError('');
    try {
      const data = await getOrderTracking(orderId, token);
      setTrackingMap(prev => ({ ...prev, [orderId]: data }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTrackingLoadingId(null);
    }
  }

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
                        {(order.DonViVanChuyen || order.MaVanDon) && (
                          <div>
                            <strong>Vận chuyển:</strong> {order.DonViVanChuyen || 'GHN'} · Mã vận đơn: <code>{order.MaVanDon || '—'}</code>
                            {order.TrangThaiGHN && <span className="badge text-bg-light border ms-2">{order.TrangThaiGHN}</span>}
                          </div>
                        )}
                        {order.ThoiGianGiaoDuKien && (
                          <div><strong>Dự kiến giao:</strong> {new Date(order.ThoiGianGiaoDuKien).toLocaleDateString('vi-VN')}</div>
                        )}
                      </div>
                      <div className="ivy-order-total-box">
                        <div>Tổng thanh toán: <strong>{formatMoney(order.TongThanhToan)}</strong></div>
                        <div className="ivy-order-actions">
                          {order.MaVanDon && (
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm"
                              disabled={trackingLoadingId === order.MaDonHang}
                              onClick={() => handleLoadTracking(order.MaDonHang)}
                            >
                              {trackingLoadingId === order.MaDonHang ? 'Đang tra cứu…' : 'Theo dõi GHN'}
                            </button>
                          )}
                          <button type="button" className="btn btn-light btn-sm" onClick={() => setExpandedId(expanded ? null : order.MaDonHang)}>
                            {expanded ? 'Ẩn lịch sử' : 'Xem lịch sử'}
                          </button>
                          {canCancel && !pendingCancel && (
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => { setCancelingId(order.MaDonHang); setCancelReason(''); setError(''); }}
                            >
                              {['CHO_XAC_NHAN', 'CHO_THANH_TOAN'].includes(order.TrangThai) ? 'Hủy đơn hàng' : 'Yêu cầu hủy'}
                            </button>
                          )}
                          {pendingCancel && <span className="badge text-bg-warning">Đang chờ duyệt hủy</span>}
                        </div>
                      </div>
                    </div>

                    {awaitingBankTransfer && (
                      <section className="ivy-bank-transfer">
                        <h3>Chuyển khoản để thanh toán</h3>
                        {bankTransfer.configured ? (
                          <div className="ivy-bank-transfer-content">
                            <BankTransferQr config={bankTransfer} order={order} />
                            <div>
                              <p><strong>{bankTransfer.bankName}</strong> · {bankTransfer.accountNumber}</p>
                              <p>Chủ tài khoản: <strong>{bankTransfer.accountName}</strong></p>
                              <p>Số tiền: <strong>{formatMoney(order.TongThanhToan)}</strong></p>
                              <p>Nội dung chuyển khoản: <code>{order.SoDon}</code></p>
                              <p className="mb-0">Sau khi ngân hàng ghi nhận giao dịch, đơn hàng sẽ tự cập nhật trạng thái thanh toán.</p>
                            </div>
                          </div>
                        ) : (
                          <div className="alert alert-warning mb-0">
                            Cửa hàng chưa cấu hình tài khoản nhận chuyển khoản. Vui lòng liên hệ cửa hàng để được hỗ trợ.
                          </div>
                        )}
                      </section>
                    )}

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

                    {trackingMap[order.MaDonHang] && (
                      <div className="ivy-order-history">
                        <h4>Hành trình vận đơn ({trackingMap[order.MaDonHang].carrier || 'GHN'} · {trackingMap[order.MaDonHang].orderCode})</h4>
                        <div className="small mb-2">
                          Trạng thái hiện tại: <strong>{trackingMap[order.MaDonHang].statusLabel || trackingMap[order.MaDonHang].status || 'Đang cập nhật'}</strong>
                        </div>
                        {trackingMap[order.MaDonHang].log?.length > 0 && (
                          <ul>
                            {trackingMap[order.MaDonHang].log.map((entry, idx) => (
                              <li key={`${entry.status}-${idx}`}>
                                <strong>{entry.status}</strong>
                                {entry.updated_date && <small> ({new Date(entry.updated_date).toLocaleString('vi-VN')})</small>}
                              </li>
                            ))}
                          </ul>
                        )}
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
