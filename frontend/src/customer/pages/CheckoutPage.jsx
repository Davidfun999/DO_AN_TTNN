import { useEffect, useRef, useState } from 'react';
import {
  calculateShippingFee,
  createAddress,
  getBankTransferConfig,
  getCart,
  getGhnDistricts,
  getGhnProvinces,
  getGhnWards,
  getShippingConfig,
  listAddresses,
  placeOrder,
} from '@customer/services/customerApi';
import StoreHeader from '@customer/components/StoreHeader';
import '@customer/assets/styles/storefront.css';

const FREE_SHIPPING_THRESHOLD = 500000n;
const STANDARD_SHIPPING_FEE = 30000n;

function formatMoney(value) {
  return `${BigInt(value || 0).toLocaleString('vi-VN')}đ`;
}

export default function CheckoutPage({ currentUser, token, cartCount, onCartSync, onNavigatePage }) {
  const [cart, setCart] = useState({ MaGioHang: null, TongSoLuong: 0, TongTienHang: '0', items: [] });
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [saveAddressToBook, setSaveAddressToBook] = useState(true);
  const [addressForm, setAddressForm] = useState({
    TenNguoiNhan: currentUser?.HoTen || '',
    SoDienThoai: currentUser?.SoDienThoai || '',
    TinhThanh: '',
    MaTinhGHN: '',
    QuanHuyen: '',
    MaQuanHuyenGHN: '',
    PhuongXa: '',
    MaPhuongXaGHN: '',
    DiaChiCuThe: '',
  });
  const [shippingConfig, setShippingConfig] = useState({ configured: false });
  const [provinces, setProvinces] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [wards, setWards] = useState([]);
  const [shippingQuote, setShippingQuote] = useState(null);
  const [calculatingFee, setCalculatingFee] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [bankTransfer, setBankTransfer] = useState({ configured: false });
  const [bankTransferError, setBankTransferError] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const idempotencyRef = useRef(`ord-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    Promise.all([
      getCart(token, controller.signal),
      listAddresses(token, controller.signal),
    ])
      .then(([cartData, addrList]) => {
        setCart(cartData);
        onCartSync?.(cartData);
        setAddresses(addrList || []);
        if (addrList?.length) {
          const defaultAddr = addrList.find(a => a.MacDinh) || addrList[0];
          setSelectedAddressId(String(defaultAddr.MaDiaChi));
          setShowNewAddress(false);
        } else {
          setShowNewAddress(true);
        }
        setLoading(false);
      })
      .catch(failure => {
        if (failure.name === 'AbortError') return;
        setError(failure.message);
        setLoading(false);
      });
    getBankTransferConfig(controller.signal)
      .then(setBankTransfer)
      .catch(failure => {
        if (failure.name !== 'AbortError') setBankTransferError(failure.message);
      });
    getShippingConfig(controller.signal)
      .then(cfg => {
        setShippingConfig(cfg || { configured: false });
        if (cfg?.configured) {
          getGhnProvinces(controller.signal).then(rows => setProvinces(rows || [])).catch(() => {});
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    if (!shippingConfig.configured || !addressForm.MaTinhGHN) {
      setDistricts([]);
      return undefined;
    }
    const controller = new AbortController();
    getGhnDistricts(addressForm.MaTinhGHN, controller.signal)
      .then(rows => setDistricts(rows || []))
      .catch(() => {});
    return () => controller.abort();
  }, [shippingConfig.configured, addressForm.MaTinhGHN]);

  useEffect(() => {
    if (!shippingConfig.configured || !addressForm.MaQuanHuyenGHN) {
      setWards([]);
      return undefined;
    }
    const controller = new AbortController();
    getGhnWards(addressForm.MaQuanHuyenGHN, controller.signal)
      .then(rows => setWards(rows || []))
      .catch(() => {});
    return () => controller.abort();
  }, [shippingConfig.configured, addressForm.MaQuanHuyenGHN]);

  const subtotal = BigInt(cart.TongTienHang || 0);
  const selectedSavedAddress = !showNewAddress && selectedAddressId
    ? addresses.find(a => String(a.MaDiaChi) === selectedAddressId)
    : null;
  const activeDistrictId = selectedSavedAddress ? selectedSavedAddress.MaQuanHuyenGHN : (addressForm.MaQuanHuyenGHN ? Number(addressForm.MaQuanHuyenGHN) : null);
  const activeWardCode = selectedSavedAddress ? selectedSavedAddress.MaPhuongXaGHN : (addressForm.MaPhuongXaGHN || '');

  useEffect(() => {
    if (!cart.items.length || !shippingConfig.configured || !activeDistrictId || !activeWardCode) {
      setShippingQuote(null);
      return undefined;
    }
    const controller = new AbortController();
    setCalculatingFee(true);
    calculateShippingFee({
      toDistrictId: activeDistrictId,
      toWardCode: activeWardCode,
      weight: Math.max(200, (cart.TongSoLuong || 1) * (shippingConfig.defaultWeightGram || 300)),
      subtotal: subtotal.toString(),
    }, controller.signal)
      .then(quote => {
        setShippingQuote(quote);
        setCalculatingFee(false);
      })
      .catch(() => {
        setShippingQuote(null);
        setCalculatingFee(false);
      });
    return () => controller.abort();
  }, [cart.items.length, cart.TongSoLuong, subtotal, shippingConfig.configured, shippingConfig.defaultWeightGram, activeDistrictId, activeWardCode]);

  const shippingFee = cart.items.length
    ? (shippingQuote ? BigInt(shippingQuote.fee || '0') : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0n : STANDARD_SHIPPING_FEE))
    : 0n;
  const totalPayable = subtotal + shippingFee;

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      let payload = {
        PhuongThuc: paymentMethod,
        GhiChu: note.trim() || null,
        KhoaDatHang: idempotencyRef.current,
      };

      if (!showNewAddress && selectedAddressId) {
        payload.MaDiaChi = Number(selectedAddressId);
      } else {
        const { TenNguoiNhan, SoDienThoai, TinhThanh, MaTinhGHN, QuanHuyen, MaQuanHuyenGHN, PhuongXa, MaPhuongXaGHN, DiaChiCuThe } = addressForm;
        if (saveAddressToBook) {
          const createdAddr = await createAddress({
            TenNguoiNhan: TenNguoiNhan.trim(),
            SoDienThoai: SoDienThoai.trim(),
            TinhThanh: TinhThanh.trim(),
            ...(MaTinhGHN ? { MaTinhGHN: Number(MaTinhGHN) } : {}),
            QuanHuyen: QuanHuyen.trim(),
            ...(MaQuanHuyenGHN ? { MaQuanHuyenGHN: Number(MaQuanHuyenGHN) } : {}),
            PhuongXa: PhuongXa.trim(),
            ...(MaPhuongXaGHN ? { MaPhuongXaGHN } : {}),
            DiaChiCuThe: DiaChiCuThe.trim(),
            MacDinh: addresses.length === 0,
          }, token);
          payload.MaDiaChi = createdAddr.MaDiaChi;
        } else {
          payload.TenNguoiNhan = TenNguoiNhan.trim();
          payload.SoDienThoaiNhan = SoDienThoai.trim();
          payload.DiaChiGiaoHang = `${DiaChiCuThe.trim()}, ${PhuongXa.trim()}, ${QuanHuyen.trim()}, ${TinhThanh.trim()}`;
          if (MaTinhGHN) payload.MaTinhGHN = Number(MaTinhGHN);
          if (MaQuanHuyenGHN) payload.MaQuanHuyenGHN = Number(MaQuanHuyenGHN);
          if (MaPhuongXaGHN) payload.MaPhuongXaGHN = MaPhuongXaGHN;
        }
      }

      const order = await placeOrder(payload, token);
      onCartSync?.({ TongSoLuong: 0 });
      onNavigatePage('orders', { created: order.SoDon });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSubmitting(false);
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
            <button type="button" onClick={() => onNavigatePage('cart')}>Giỏ hàng</button>
            <span>/</span>
            <strong>Đặt hàng</strong>
          </nav>

          <h1 className="ivy-cart-heading">Đặt hàng</h1>

          {error && <div className="alert alert-danger" role="alert">{error}</div>}

          {loading ? (
            <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang tải thông tin đặt hàng…</div>
          ) : !cart.items.length ? (
            <div className="ivy-cart-empty">
              <i className="bi bi-bag" />
              <h2>Giỏ hàng đang trống</h2>
              <p>Vui lòng thêm sản phẩm vào giỏ hàng trước khi thanh toán.</p>
              <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('shop')}>TIẾP TỤC MUA SẮM</button>
            </div>
          ) : (
            <form className="ivy-checkout-layout" onSubmit={handleSubmit}>
              <section className="ivy-checkout-left">
                <div className="ivy-checkout-box">
                  <div className="ivy-checkout-box-head">
                    <h2>1. Địa chỉ giao hàng</h2>
                    {addresses.length > 0 && (
                      <button
                        type="button"
                        className="ivy-text-link"
                        onClick={() => setShowNewAddress(v => !v)}
                      >
                        {showNewAddress ? 'Chọn từ sổ địa chỉ' : '+ Thêm địa chỉ mới'}
                      </button>
                    )}
                  </div>

                  {!showNewAddress && addresses.length > 0 ? (
                    <div className="ivy-address-list">
                      {addresses.map(addr => (
                        <label
                          key={addr.MaDiaChi}
                          className={`ivy-address-card ${selectedAddressId === String(addr.MaDiaChi) ? 'active' : ''}`}
                        >
                          <input
                            type="radio"
                            name="selectedAddress"
                            checked={selectedAddressId === String(addr.MaDiaChi)}
                            onChange={() => setSelectedAddressId(String(addr.MaDiaChi))}
                          />
                          <div>
                            <div className="ivy-address-top">
                              <strong>{addr.TenNguoiNhan}</strong>
                              <span>{addr.SoDienThoai}</span>
                              {addr.MacDinh && <span className="ivy-default-pill">Mặc định</span>}
                            </div>
                            <div className="ivy-address-line">
                              {addr.DiaChiCuThe}, {addr.PhuongXa}, {addr.QuanHuyen}, {addr.TinhThanh}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <fieldset disabled={submitting} className="ivy-register-grid">
                      <div className="ivy-field">
                        <label htmlFor="ck-name">Họ tên người nhận *</label>
                        <input id="ck-name" className="ivy-input" required value={addressForm.TenNguoiNhan} onChange={e => setAddressForm(p => ({ ...p, TenNguoiNhan: e.target.value }))} />
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="ck-phone">Số điện thoại *</label>
                        <input id="ck-phone" className="ivy-input" required value={addressForm.SoDienThoai} onChange={e => setAddressForm(p => ({ ...p, SoDienThoai: e.target.value }))} />
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="ck-city">Tỉnh / Thành phố *</label>
                        {shippingConfig.configured && provinces.length > 0 ? (
                          <select
                            id="ck-city"
                            className="ivy-input"
                            required
                            value={addressForm.MaTinhGHN}
                            onChange={e => {
                              const selected = provinces.find(p => String(p.ProvinceID) === e.target.value);
                              setAddressForm(p => ({
                                ...p,
                                MaTinhGHN: e.target.value,
                                TinhThanh: selected?.ProvinceName || '',
                                MaQuanHuyenGHN: '',
                                QuanHuyen: '',
                                MaPhuongXaGHN: '',
                                PhuongXa: '',
                              }));
                            }}
                          >
                            <option value="">Chọn Tỉnh / Thành phố (GHN)</option>
                            {provinces.map(p => (
                              <option key={p.ProvinceID} value={p.ProvinceID}>{p.ProvinceName}</option>
                            ))}
                          </select>
                        ) : (
                          <input id="ck-city" className="ivy-input" required placeholder="vd: TP. Hồ Chí Minh" value={addressForm.TinhThanh} onChange={e => setAddressForm(p => ({ ...p, TinhThanh: e.target.value }))} />
                        )}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="ck-district">Quận / Huyện *</label>
                        {shippingConfig.configured && provinces.length > 0 ? (
                          <select
                            id="ck-district"
                            className="ivy-input"
                            required
                            disabled={!addressForm.MaTinhGHN}
                            value={addressForm.MaQuanHuyenGHN}
                            onChange={e => {
                              const selected = districts.find(d => String(d.DistrictID) === e.target.value);
                              setAddressForm(p => ({
                                ...p,
                                MaQuanHuyenGHN: e.target.value,
                                QuanHuyen: selected?.DistrictName || '',
                                MaPhuongXaGHN: '',
                                PhuongXa: '',
                              }));
                            }}
                          >
                            <option value="">Chọn Quận / Huyện</option>
                            {districts.map(d => (
                              <option key={d.DistrictID} value={d.DistrictID}>{d.DistrictName}</option>
                            ))}
                          </select>
                        ) : (
                          <input id="ck-district" className="ivy-input" required placeholder="vd: Quận 1" value={addressForm.QuanHuyen} onChange={e => setAddressForm(p => ({ ...p, QuanHuyen: e.target.value }))} />
                        )}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="ck-ward">Phường / Xã *</label>
                        {shippingConfig.configured && provinces.length > 0 ? (
                          <select
                            id="ck-ward"
                            className="ivy-input"
                            required
                            disabled={!addressForm.MaQuanHuyenGHN}
                            value={addressForm.MaPhuongXaGHN}
                            onChange={e => {
                              const selected = wards.find(w => String(w.WardCode) === e.target.value);
                              setAddressForm(p => ({
                                ...p,
                                MaPhuongXaGHN: e.target.value,
                                PhuongXa: selected?.WardName || '',
                              }));
                            }}
                          >
                            <option value="">Chọn Phường / Xã</option>
                            {wards.map(w => (
                              <option key={w.WardCode} value={w.WardCode}>{w.WardName}</option>
                            ))}
                          </select>
                        ) : (
                          <input id="ck-ward" className="ivy-input" required placeholder="vd: Phường Bến Nghé" value={addressForm.PhuongXa} onChange={e => setAddressForm(p => ({ ...p, PhuongXa: e.target.value }))} />
                        )}
                      </div>
                      <div className="ivy-field">
                        <label htmlFor="ck-street">Địa chỉ cụ thể *</label>
                        <input id="ck-street" className="ivy-input" required placeholder="Số nhà, tên đường…" value={addressForm.DiaChiCuThe} onChange={e => setAddressForm(p => ({ ...p, DiaChiCuThe: e.target.value }))} />
                      </div>
                      <div className="ivy-field" style={{ gridColumn: '1 / -1' }}>
                        <label className="ivy-checkbox">
                          <input type="checkbox" checked={saveAddressToBook} onChange={e => setSaveAddressToBook(e.target.checked)} />
                          <span>Lưu vào sổ địa chỉ cho lần mua sau</span>
                        </label>
                      </div>
                    </fieldset>
                  )}
                </div>

                <div className="ivy-checkout-box">
                  <h2>2. Phương thức thanh toán</h2>
                  <div className="ivy-payment-list">
                    <label className={`ivy-address-card ${paymentMethod === 'COD' ? 'active' : ''}`}>
                      <input type="radio" name="paymentMethod" checked={paymentMethod === 'COD'} onChange={() => setPaymentMethod('COD')} />
                      <div>
                        <strong>Thanh toán khi giao hàng (COD)</strong>
                        <div className="ivy-address-line">Kiểm tra hàng và thanh toán tiền mặt cho nhân viên giao nhận.</div>
                      </div>
                    </label>
                    <label className={`ivy-address-card ${paymentMethod === 'CHUYEN_KHOAN' ? 'active' : ''}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'CHUYEN_KHOAN'}
                        disabled={!bankTransfer.configured}
                        onChange={() => setPaymentMethod('CHUYEN_KHOAN')}
                      />
                      <div>
                        <strong>Chuyển khoản ngân hàng (VietQR)</strong>
                        <div className="ivy-address-line">
                          Quét mã QR trong trang đơn hàng; hệ thống sẽ tự xác nhận sau khi ngân hàng báo nhận tiền.
                          {bankTransfer.configured ? (
                            <span className="d-block mt-1">
                              {bankTransfer.bankName} · {bankTransfer.accountNumber} · {bankTransfer.accountName}
                            </span>
                          ) : (
                            <span className="d-block text-warning mt-1">
                              {bankTransferError || 'Chuyển khoản hiện chưa khả dụng vì cửa hàng chưa cấu hình tài khoản nhận tiền.'}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="ivy-checkout-box">
                  <h2>3. Ghi chú đơn hàng</h2>
                  <textarea
                    className="form-control"
                    rows={3}
                    maxLength={1000}
                    placeholder="Ghi chú thêm về thời gian nhận hàng hoặc yêu cầu giao hàng…"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                  />
                </div>
              </section>

              <aside className="ivy-cart-summary">
                <h2>Đơn hàng của bạn ({cart.TongSoLuong} sp)</h2>

                <div className="ivy-checkout-items">
                  {cart.items.map(item => (
                    <div key={item.MaBienThe} className="ivy-checkout-item">
                      <div className="ivy-checkout-item-info">
                        <strong>{item.SanPham?.TenSanPham || item.SKU}</strong>
                        <small>{item.MauSac?.TenMau} · Size {item.KichCo?.TenKichCo} · SL: {item.SoLuong}</small>
                      </div>
                      <span>{formatMoney(item.ThanhTien)}</span>
                    </div>
                  ))}
                </div>

                <div className="ivy-summary-row">
                  <span>Tổng tiền hàng</span>
                  <strong>{formatMoney(subtotal)}</strong>
                </div>
                <div className="ivy-summary-row">
                  <span>
                    Phí vận chuyển
                    {shippingQuote?.provider === 'GHN' && <small className="text-muted ms-1">(GHN)</small>}
                  </span>
                  <strong>{calculatingFee ? 'Đang tính…' : (shippingFee === 0n ? 'Miễn phí' : formatMoney(shippingFee))}</strong>
                </div>
                <div className="ivy-summary-row ivy-summary-total">
                  <span>Tổng thanh toán</span>
                  <strong>{formatMoney(totalPayable)}</strong>
                </div>

                <p className="ivy-summary-note">
                  <i className="bi bi-truck me-1" />
                  Miễn phí vận chuyển cho đơn hàng từ 500.000đ.
                </p>

                <button type="submit" className="ivy-btn-dark w-100" disabled={submitting}>
                  {submitting ? 'ĐANG TẠO ĐƠN HÀNG…' : 'HOÀN TẤT ĐẶT HÀNG'}
                </button>
                <button type="button" className="ivy-btn-outline w-100 mt-2" disabled={submitting} onClick={() => onNavigatePage('cart')}>
                  Quay lại giỏ hàng
                </button>
              </aside>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
