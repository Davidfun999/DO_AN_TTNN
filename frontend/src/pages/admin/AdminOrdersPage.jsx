import { useEffect, useState } from 'react';
import {
  cancelAdminGhnShipment,
  createAdminGhnShipment,
  getGhnDistricts,
  getGhnProvinces,
  getGhnWards,
  getShippingConfig,
  listAdminOrders,
  resolveOrderCancelRequest,
  syncAdminGhnShipment,
  updateAdminOrderStatus,
} from '@/services/api';
import Modal from '@/components/common/Modal';
import { roleDisplayName } from '@/utils/authz';

const STATUS_META = {
  CHO_THANH_TOAN: { label: 'Chờ thanh toán', cls: 'bg-warning-subtle text-warning-emphasis' },
  CHO_XAC_NHAN: { label: 'Chờ xác nhận', cls: 'bg-warning-subtle text-warning-emphasis' },
  DA_XAC_NHAN: { label: 'Đã xác nhận', cls: 'bg-primary-subtle text-primary-emphasis' },
  DANG_CHUAN_BI: { label: 'Đang chuẩn bị', cls: 'bg-info-subtle text-info-emphasis' },
  DANG_GIAO: { label: 'Đang giao hàng', cls: 'bg-info-subtle text-info-emphasis' },
  DA_GIAO: { label: 'Đã giao', cls: 'bg-success-subtle text-success-emphasis' },
  HOAN_THANH: { label: 'Hoàn thành', cls: 'bg-success-subtle text-success-emphasis' },
  DA_HUY: { label: 'Đã hủy', cls: 'bg-danger-subtle text-danger-emphasis' },
};

const NEXT_ACTIONS = {
  CHO_THANH_TOAN: [
    { status: 'DA_XAC_NHAN', label: 'Xác nhận đã TT', cls: 'btn-primary' },
    { status: 'DA_HUY', label: 'Hủy đơn', cls: 'btn-outline-danger' },
  ],
  CHO_XAC_NHAN: [
    { status: 'DA_XAC_NHAN', label: 'Duyệt xác nhận', cls: 'btn-primary' },
    { status: 'DA_HUY', label: 'Hủy đơn', cls: 'btn-outline-danger' },
  ],
  DA_XAC_NHAN: [
    { status: 'DANG_CHUAN_BI', label: 'Chuẩn bị hàng', cls: 'btn-outline-primary' },
    { status: 'DANG_GIAO', label: 'Bàn giao vận chuyển', cls: 'btn-primary', needsShipping: true },
    { status: 'DA_HUY', label: 'Hủy đơn', cls: 'btn-outline-danger' },
  ],
  DANG_CHUAN_BI: [
    { status: 'DANG_GIAO', label: 'Bàn giao vận chuyển', cls: 'btn-primary', needsShipping: true },
    { status: 'DA_HUY', label: 'Hủy đơn', cls: 'btn-outline-danger' },
  ],
  DANG_GIAO: [
    { status: 'DA_GIAO', label: 'Đã giao hàng', cls: 'btn-outline-success' },
    { status: 'HOAN_THANH', label: 'Hoàn thành đơn', cls: 'btn-success' },
  ],
  DA_GIAO: [
    { status: 'HOAN_THANH', label: 'Hoàn thành đơn', cls: 'btn-success' },
  ],
};

function formatMoney(value) {
  return `${BigInt(value || 0).toLocaleString('vi-VN')} ₫`;
}

export default function AdminOrdersPage({ currentUser, token, onOpenAuth, onLogout }) {
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shippingModal, setShippingModal] = useState(null);
  const [shippingForm, setShippingForm] = useState({ DonViVanChuyen: '', MaVanDon: '', GhiChu: '' });
  const [ghnConfig, setGhnConfig] = useState({ configured: false });
  const [ghnModal, setGhnModal] = useState(null);
  const [ghnProvinces, setGhnProvinces] = useState([]);
  const [ghnDistricts, setGhnDistricts] = useState([]);
  const [ghnWards, setGhnWards] = useState([]);
  const [ghnForm, setGhnForm] = useState({
    provinceId: '',
    toDistrictId: '',
    toWardCode: '',
    weight: '500',
    requiredNote: 'CHOXEMHANGKHONGTHU',
    paymentTypeId: '1',
    note: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    getShippingConfig(controller.signal)
      .then(cfg => {
        setGhnConfig(cfg || { configured: false });
        if (cfg?.configured) {
          getGhnProvinces(controller.signal).then(rows => setGhnProvinces(rows || [])).catch(() => {});
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!ghnConfig.configured || !ghnForm.provinceId) {
      setGhnDistricts([]);
      return undefined;
    }
    const controller = new AbortController();
    getGhnDistricts(ghnForm.provinceId, controller.signal).then(rows => setGhnDistricts(rows || [])).catch(() => {});
    return () => controller.abort();
  }, [ghnConfig.configured, ghnForm.provinceId]);

  useEffect(() => {
    if (!ghnConfig.configured || !ghnForm.toDistrictId) {
      setGhnWards([]);
      return undefined;
    }
    const controller = new AbortController();
    getGhnWards(ghnForm.toDistrictId, controller.signal).then(rows => setGhnWards(rows || [])).catch(() => {});
    return () => controller.abort();
  }, [ghnConfig.configured, ghnForm.toDistrictId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listAdminOrders({
      page,
      limit: 10,
      ...(statusFilter ? { TrangThai: statusFilter } : {}),
      ...(search ? { q: search } : {}),
    }, token, controller.signal)
      .then(result => {
        setOrders(result.data || []);
        setMeta(result.meta || { page: 1, limit: 10, total: 0, totalPages: 0 });
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    async function handleCreateGhn(event) {
    event.preventDefault();
    if (!ghnModal) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        weight: Number(ghnForm.weight) || 500,
        requiredNote: ghnForm.requiredNote,
        paymentTypeId: Number(ghnForm.paymentTypeId) || 1,
        note: ghnForm.note.trim() || null,
      };
      if (ghnForm.toDistrictId) payload.toDistrictId = Number(ghnForm.toDistrictId);
      if (ghnForm.toWardCode) payload.toWardCode = ghnForm.toWardCode;

      const result = await createAdminGhnShipment(ghnModal.MaDonHang, payload, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === ghnModal.MaDonHang ? result.order : item)));
      }
      setGhnModal(null);
      setNotice(`Đã tạo vận đơn GHN ${result?.shipment?.orderCode || ''} cho đơn ${ghnModal.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await syncAdminGhnShipment(order.MaDonHang, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? result.order : item)));
      }
      setNotice(`Đã đồng bộ GHN cho đơn ${order.SoDon}: ${result?.tracking?.statusLabel || result?.tracking?.status || 'Cập nhật thành công'}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await cancelAdminGhnShipment(order.MaDonHang, token);
      setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? updated : item)));
      setNotice(`Đã hủy vận đơn GHN ${order.MaVanDon} của đơn ${order.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return () => controller.abort();
  }, [page, statusFilter, search, revision, token]);

  async function changeStatus(order, nextStatus, extra = {}) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateAdminOrderStatus(order.MaDonHang, { TrangThai: nextStatus, ...extra }, token);
      setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? updated : item)));
      setShippingModal(null);
      setNotice(`Đã cập nhật đơn ${updated.SoDon} sang trạng thái "${STATUS_META[updated.TrangThai]?.label || updated.TrangThai}".`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelDecision(order, request, decision) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await resolveOrderCancelRequest(order.MaDonHang, request.MaYeuCauHuy, { TrangThai: decision }, token);
      setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? updated : item)));
      setNotice(decision === 'DA_DUYET'
        ? `Đã duyệt hủy đơn ${updated.SoDon} và hoàn lại tồn kho.`
        : `Đã từ chối yêu cầu hủy đơn ${updated.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGhn(event) {
    event.preventDefault();
    if (!ghnModal) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        weight: Number(ghnForm.weight) || 500,
        requiredNote: ghnForm.requiredNote,
        paymentTypeId: Number(ghnForm.paymentTypeId) || 1,
        note: ghnForm.note.trim() || null,
      };
      if (ghnForm.toDistrictId) payload.toDistrictId = Number(ghnForm.toDistrictId);
      if (ghnForm.toWardCode) payload.toWardCode = ghnForm.toWardCode;

      const result = await createAdminGhnShipment(ghnModal.MaDonHang, payload, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === ghnModal.MaDonHang ? result.order : item)));
      }
      setGhnModal(null);
      setNotice(`Đã tạo vận đơn GHN ${result?.shipment?.orderCode || ''} cho đơn ${ghnModal.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await syncAdminGhnShipment(order.MaDonHang, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? result.order : item)));
      }
      setNotice(`Đã đồng bộ GHN cho đơn ${order.SoDon}: ${result?.tracking?.statusLabel || result?.tracking?.status || 'Cập nhật thành công'}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await cancelAdminGhnShipment(order.MaDonHang, token);
      setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? updated : item)));
      setNotice(`Đã hủy vận đơn GHN ${order.MaVanDon} của đơn ${order.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="breadcrumb-text">Vận hành <i className="bi bi-chevron-right" /><strong>Duyệt đơn hàng</strong></div>
        <div className="topbar-user">
          <button type="button" className="btn btn-light btn-sm d-inline-flex align-items-center gap-2" onClick={() => onOpenAuth('profile')}>
            <span className="avatar">{(currentUser?.HoTen || 'U').trim().charAt(0).toUpperCase()}</span>
            <span>{currentUser?.HoTen} · {roleDisplayName(currentUser)}</span>
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm ms-2" onClick={onLogout}>Đăng xuất</button>
        </div>
      </header>

      <section className="page-content">
        <div className="page-heading">
          <div>
            <div className="eyebrow">VẬN HÀNH ĐƠN HÀNG</div>
            <h1>Quản lý & duyệt đơn hàng</h1>
            <p>Xác nhận đơn mới của khách hàng, cập nhật trạng thái vận chuyển và xử lý yêu cầu hủy đơn.</p>
          </div>
          <button type="button" className="btn btn-light" disabled={loading || busy} onClick={() => setRevision(r => r + 1)}>
            <i className="bi bi-arrow-clockwise me-1" />Tải lại
          </button>
        </div>

        <div className="summary-card">
          <div className="summary-icon"><i className="bi bi-receipt-cutoff" /></div>
          <div>
            <span>Đơn hàng phù hợp</span>
            <strong>{loading ? '—' : meta.total.toLocaleString('vi-VN')}</strong>
          </div>
        </div>

        <section className="products-panel">
          <div className="panel-heading">
            <h2>Danh sách đơn hàng</h2>
            <div className="panel-tools">
              <form className="search-form" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}>
                <i className="bi bi-search" />
                <input
                  aria-label="Tìm đơn hàng"
                  placeholder="Mã đơn, tên người nhận, SĐT"
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                />
                <button className="btn btn-primary btn-sm">Tìm kiếm</button>
              </form>
              <select
                className="form-select form-select-sm"
                style={{ width: 'auto' }}
                value={statusFilter}
                onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              >
                <option value="">Tất cả trạng thái</option>
                {Object.entries(STATUS_META).map(([code, item]) => (
                  <option key={code} value={code}>{item.label}</option>
                ))}
              </select>
            </div>
          </div>

          {notice && <div className="alert alert-success mx-3 mt-3" role="status">{notice}</div>}
          {error && <div className="alert alert-danger mx-3 mt-3" role="alert">{error}</div>}

          <div className="p-3 d-grid gap-3">
            {loading ? (
              <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải đơn hàng…</div>
            ) : !orders.length ? (
              <div className="empty-state"><i className="bi bi-inbox" /><strong>Chưa có đơn hàng nào</strong><span>Các đơn khách hàng đặt sẽ hiển thị tại đây để duyệt.</span></div>
            ) : orders.map(order => {
              const st = STATUS_META[order.TrangThai] || { label: order.TrangThai, cls: 'bg-secondary-subtle text-secondary-emphasis' };
              const actions = NEXT_ACTIONS[order.TrangThai] || [];
              const pendingCancel = (order.YeuCauHuyDons || []).find(r => r.TrangThai === 'CHO_XU_LY');

              async function handleCreateGhn(event) {
    event.preventDefault();
    if (!ghnModal) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        weight: Number(ghnForm.weight) || 500,
        requiredNote: ghnForm.requiredNote,
        paymentTypeId: Number(ghnForm.paymentTypeId) || 1,
        note: ghnForm.note.trim() || null,
      };
      if (ghnForm.toDistrictId) payload.toDistrictId = Number(ghnForm.toDistrictId);
      if (ghnForm.toWardCode) payload.toWardCode = ghnForm.toWardCode;

      const result = await createAdminGhnShipment(ghnModal.MaDonHang, payload, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === ghnModal.MaDonHang ? result.order : item)));
      }
      setGhnModal(null);
      setNotice(`Đã tạo vận đơn GHN ${result?.shipment?.orderCode || ''} cho đơn ${ghnModal.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await syncAdminGhnShipment(order.MaDonHang, token);
      if (result?.order) {
        setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? result.order : item)));
      }
      setNotice(`Đã đồng bộ GHN cho đơn ${order.SoDon}: ${result?.tracking?.statusLabel || result?.tracking?.status || 'Cập nhật thành công'}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelGhn(order) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await cancelAdminGhnShipment(order.MaDonHang, token);
      setOrders(prev => prev.map(item => (item.MaDonHang === order.MaDonHang ? updated : item)));
      setNotice(`Đã hủy vận đơn GHN ${order.MaVanDon} của đơn ${order.SoDon}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
                <article key={order.MaDonHang} className="border rounded-3 p-3 bg-white">
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 pb-2 mb-2 border-bottom">
                    <div>
                      <strong className="me-2">{order.SoDon}</strong>
                      <span className={`badge rounded-pill ${st.cls}`}>{st.label}</span>
                      <div className="small text-muted mt-1">
                        Đặt lúc: {new Date(order.NgayTao).toLocaleString('vi-VN')} · Thanh toán: <strong>{order.PhuongThuc === 'COD' ? 'COD' : 'Chuyển khoản'}</strong>
                        {order.TaiKhoan && <> · Tài khoản: <strong>{order.TaiKhoan.TenDangNhap}</strong></>}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="fw-bold fs-6">{formatMoney(order.TongThanhToan)}</div>
                      <small className="text-muted">Ship: {order.PhiVanChuyen === '0' ? 'Miễn phí' : formatMoney(order.PhiVanChuyen)}</small>
                    </div>
                  </div>

                  <div className="row g-3 small">
                    <div className="col-md-5">
                      <div><strong>Người nhận:</strong> {order.TenNguoiNhan} ({order.SoDienThoaiNhan})</div>
                      <div><strong>Địa chỉ:</strong> {order.DiaChiGiaoHang}</div>
                      {order.GhiChu && <div><strong>Ghi chú:</strong> {order.GhiChu}</div>}
                      {(order.DonViVanChuyen || order.MaVanDon) && (
                        <div>
                          <strong>Vận chuyển:</strong> {order.DonViVanChuyen || '—'} · Mã vận đơn: <code>{order.MaVanDon || '—'}</code>
                          {order.TrangThaiGHN && <span className="badge bg-secondary-subtle text-secondary-emphasis ms-2">GHN: {order.TrangThaiGHN}</span>}
                        </div>
                      )}
                      {order.ThoiGianGiaoDuKien && (
                        <div><strong>Dự kiến giao:</strong> {new Date(order.ThoiGianGiaoDuKien).toLocaleDateString('vi-VN')}</div>
                      )}
                    </div>
                    <div className="col-md-7">
                      {(order.ChiTiets || []).map(item => (
                        <div key={item.MaCTDonHang} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                          <div>
                            <strong>{item.TenSanPhamChupLai}</strong>
                            <span className="text-muted ms-2">({item.MauChupLai} / {item.KichCoChupLai}) × {item.SoLuong}</span>
                          </div>
                          <span>{formatMoney(BigInt(item.DonGia) * BigInt(item.SoLuong))}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {pendingCancel && (
                    <div className="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3 mb-0 py-2">
                      <div className="small">
                        <strong>Khách yêu cầu hủy đơn:</strong> {pendingCancel.LyDo}
                      </div>
                      <div className="d-flex gap-2">
                        <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => handleCancelDecision(order, pendingCancel, 'DA_DUYET')}>
                          Duyệt hủy & hoàn kho
                        </button>
                        <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={() => handleCancelDecision(order, pendingCancel, 'TU_CHOI')}>
                          Từ chối
                        </button>
                      </div>
                    </div>
                  )}

                  {(actions.length > 0 || (order.MaVanDon && order.DonViVanChuyen === 'GHN')) && (
                    <div className="d-flex justify-content-end flex-wrap gap-2 mt-3 pt-2 border-top">
                      {['DA_XAC_NHAN', 'DANG_CHUAN_BI'].includes(order.TrangThai) && !order.MaVanDon && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          disabled={busy}
                          onClick={() => {
                            const qty = (order.ChiTiets || []).reduce((s, i) => s + Number(i.SoLuong || 0), 0) || 1;
                            setGhnModal(order);
                            setGhnForm({
                              provinceId: order.MaTinhGHN ? String(order.MaTinhGHN) : '',
                              toDistrictId: order.MaQuanHuyenGHN ? String(order.MaQuanHuyenGHN) : '',
                              toWardCode: order.MaPhuongXaGHN || '',
                              weight: String(Math.max(200, qty * (ghnConfig.defaultWeightGram || 300))),
                              requiredNote: 'CHOXEMHANGKHONGTHU',
                              paymentTypeId: '1',
                              note: order.GhiChu || '',
                            });
                          }}
                        >
                          <i className="bi bi-truck me-1" />Tạo vận đơn GHN
                        </button>
                      )}
                      {order.MaVanDon && order.DonViVanChuyen === 'GHN' && (
                        <>
                          <button type="button" className="btn btn-sm btn-outline-info" disabled={busy} onClick={() => handleSyncGhn(order)}>
                            <i className="bi bi-arrow-repeat me-1" />Đồng bộ GHN
                          </button>
                          {order.TrangThai === 'DANG_GIAO' && order.TrangThaiGHN !== 'cancel' && (
                            <button type="button" className="btn btn-sm btn-outline-warning" disabled={busy} onClick={() => handleCancelGhn(order)}>
                              Hủy vận đơn GHN
                            </button>
                          )}
                        </>
                      )}
                      {actions.map(act => (
                        <button
                          key={act.status}
                          type="button"
                          className={`btn btn-sm ${act.cls}`}
                          disabled={busy}
                          onClick={() => {
                            if (act.needsShipping) {
                              setShippingModal(order);
                              setShippingForm({ DonViVanChuyen: order.DonViVanChuyen || '', MaVanDon: order.MaVanDon || '', GhiChu: '' });
                            } else {
                              changeStatus(order, act.status);
                            }
                          }}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <footer className="table-footer">
            <span>{loading ? 'Đang tải…' : `${meta.total} đơn hàng`}</span>
            <nav className="pagination-controls" aria-label="Phân trang">
              <button className="page-button" disabled={busy || loading || page === 1} onClick={() => setPage(p => p - 1)}><i className="bi bi-chevron-left" /></button>
              <span>Trang {page} / {Math.max(1, meta.totalPages)}</span>
              <button className="page-button" disabled={busy || loading || page >= meta.totalPages} onClick={() => setPage(p => p + 1)}><i className="bi bi-chevron-right" /></button>
            </nav>
          </footer>
        </section>
      </section>

      {shippingModal && (
        <Modal title={`Bàn giao vận chuyển · ${shippingModal.SoDon}`} busy={busy} onClose={() => setShippingModal(null)}>
          <form onSubmit={e => {
            e.preventDefault();
            changeStatus(shippingModal, 'DANG_GIAO', {
              DonViVanChuyen: shippingForm.DonViVanChuyen.trim() || null,
              MaVanDon: shippingForm.MaVanDon.trim() || null,
              GhiChu: shippingForm.GhiChu.trim() || null,
            });
          }}>
            <div className="modal-body-custom">
              <div className="mb-3">
                <label className="form-label" htmlFor="ship-carrier">Đơn vị vận chuyển</label>
                <input id="ship-carrier" className="form-control" placeholder="vd: GHN, GHTK, Viettel Post" value={shippingForm.DonViVanChuyen} onChange={e => setShippingForm(p => ({ ...p, DonViVanChuyen: e.target.value }))} />
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="ship-code">Mã vận đơn</label>
                <input id="ship-code" className="form-control" placeholder="vd: GHN884129" value={shippingForm.MaVanDon} onChange={e => setShippingForm(p => ({ ...p, MaVanDon: e.target.value }))} />
              </div>
              <div className="mb-2">
                <label className="form-label" htmlFor="ship-note">Ghi chú</label>
                <input id="ship-note" className="form-control" placeholder="Ghi chú bàn giao…" value={shippingForm.GhiChu} onChange={e => setShippingForm(p => ({ ...p, GhiChu: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer-custom">
              <button type="button" className="btn btn-light" disabled={busy} onClick={() => setShippingModal(null)}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Xác nhận giao hàng'}</button>
            </div>
          </form>
        </Modal>
      )}
      {ghnModal && (
        <Modal title={`Tạo vận đơn GHN · ${ghnModal.SoDon}`} busy={busy} onClose={() => setGhnModal(null)}>
          <form onSubmit={handleCreateGhn}>
            <div className="modal-body-custom">
              {!ghnConfig.configured && (
                <div className="alert alert-warning small">
                  Chưa cấu hình <code>GHN_TOKEN</code> và <code>GHN_SHOP_ID</code> trong file <code>.env</code> của backend.
                </div>
              )}
              <div className="small text-muted mb-3">
                <div><strong>Người nhận:</strong> {ghnModal.TenNguoiNhan} ({ghnModal.SoDienThoaiNhan})</div>
                <div><strong>Địa chỉ:</strong> {ghnModal.DiaChiGiaoHang}</div>
                <div><strong>Thu hộ (COD):</strong> {ghnModal.PhuongThuc === 'COD' ? formatMoney(ghnModal.TongThanhToan) : '0 ₫ (Đã/Chuyển khoản)'}</div>
              </div>
              {(!ghnModal.MaQuanHuyenGHN || !ghnModal.MaPhuongXaGHN) && (
                <div className="row g-2 mb-3">
                  {ghnProvinces.length > 0 ? (
                    <>
                      <div className="col-md-4">
                        <label className="form-label" htmlFor="ghn-prov">Tỉnh/TP (GHN)</label>
                        <select
                          id="ghn-prov"
                          className="form-select form-select-sm"
                          value={ghnForm.provinceId}
                          onChange={e => setGhnForm(p => ({ ...p, provinceId: e.target.value, toDistrictId: '', toWardCode: '' }))}
                        >
                          <option value="">Chọn tỉnh</option>
                          {ghnProvinces.map(p => <option key={p.ProvinceID} value={p.ProvinceID}>{p.ProvinceName}</option>)}
                        </select>
                      </div>
                      <div className="col-md-4">
                        <label className="form-label" htmlFor="ghn-dist">Quận/Huyện *</label>
                        <select
                          id="ghn-dist"
                          className="form-select form-select-sm"
                          required
                          disabled={!ghnForm.provinceId}
                          value={ghnForm.toDistrictId}
                          onChange={e => setGhnForm(p => ({ ...p, toDistrictId: e.target.value, toWardCode: '' }))}
                        >
                          <option value="">Chọn quận/huyện</option>
                          {ghnDistricts.map(d => <option key={d.DistrictID} value={d.DistrictID}>{d.DistrictName}</option>)}
                        </select>
                      </div>
                      <div className="col-md-4">
                        <label className="form-label" htmlFor="ghn-ward">Phường/Xã *</label>
                        <select
                          id="ghn-ward"
                          className="form-select form-select-sm"
                          required
                          disabled={!ghnForm.toDistrictId}
                          value={ghnForm.toWardCode}
                          onChange={e => setGhnForm(p => ({ ...p, toWardCode: e.target.value }))}
                        >
                          <option value="">Chọn phường/xã</option>
                          {ghnWards.map(w => <option key={w.WardCode} value={w.WardCode}>{w.WardName}</option>)}
                        </select>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="ghn-dist-id">Mã Quận/Huyện GHN *</label>
                        <input id="ghn-dist-id" className="form-control form-control-sm" required placeholder="vd: 1444" value={ghnForm.toDistrictId} onChange={e => setGhnForm(p => ({ ...p, toDistrictId: e.target.value }))} />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label" htmlFor="ghn-ward-code">Mã Phường/Xã GHN *</label>
                        <input id="ghn-ward-code" className="form-control form-control-sm" required placeholder="vd: 20308" value={ghnForm.toWardCode} onChange={e => setGhnForm(p => ({ ...p, toWardCode: e.target.value }))} />
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="row g-2 mb-3">
                <div className="col-md-4">
                  <label className="form-label" htmlFor="ghn-weight">Khối lượng (gram)</label>
                  <input id="ghn-weight" type="number" min="50" max="50000" className="form-control form-control-sm" value={ghnForm.weight} onChange={e => setGhnForm(p => ({ ...p, weight: e.target.value }))} />
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="ghn-pay">Người trả phí ship</label>
                  <select id="ghn-pay" className="form-select form-select-sm" value={ghnForm.paymentTypeId} onChange={e => setGhnForm(p => ({ ...p, paymentTypeId: e.target.value }))}>
                    <option value="1">Shop trả phí (1)</option>
                    <option value="2">Người nhận trả (2)</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="ghn-req-note">Lưu ý giao hàng</label>
                  <select id="ghn-req-note" className="form-select form-select-sm" value={ghnForm.requiredNote} onChange={e => setGhnForm(p => ({ ...p, requiredNote: e.target.value }))}>
                    <option value="CHOXEMHANGKHONGTHU">Cho xem, không thử</option>
                    <option value="CHOTHUHANG">Cho thử hàng</option>
                    <option value="KHONGCHOXEMHANG">Không cho xem hàng</option>
                  </select>
                </div>
              </div>
              <div className="mb-2">
                <label className="form-label" htmlFor="ghn-note">Ghi chú cho shipper GHN</label>
                <input id="ghn-note" className="form-control form-control-sm" placeholder="vd: Giao giờ hành chính" value={ghnForm.note} onChange={e => setGhnForm(p => ({ ...p, note: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer-custom">
              <button type="button" className="btn btn-light" disabled={busy} onClick={() => setGhnModal(null)}>Hủy</button>
              <button type="submit" className="btn btn-success" disabled={busy || !ghnConfig.configured}>{busy ? 'Đang gửi GHN…' : 'Tạo vận đơn GHN'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
