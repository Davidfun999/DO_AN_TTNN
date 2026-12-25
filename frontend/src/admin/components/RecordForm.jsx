import { useRef, useState } from 'react';
import Modal from '@admin/components/Modal';
import ImagePicker from '@admin/components/ImagePicker';
import { buildVariantSku, formFields, initialValues, multipartPayload, parentOptions, resources, toPayload } from '@admin/utils/resources';

export function optionLabel(source, row) {
  if (source === 'images') return `Ảnh #${row.MaAnhSanPham}`;
  const config = resources[source];
  return `${row[config.name]}${row.MaHang ? ` · ${row.MaHang}` : ''} (#${row[config.pk]})`;
}
export default function RecordForm({ resource, record, mode = '', lookups, busy, selectedProduct, onClose, onSave, onReload, onImages, onUploadImage, onAdjustStock, onGenerateCode }) {
  const config = resources[resource];
  const fields = formFields(config, record, mode);
  const [values, setValues] = useState(() => initialValues(config, record, mode));
  const [files, setFiles] = useState([]);
  const [error, setError] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [affected, setAffected] = useState(record?.SoBienTheSuDung || 0);
  const [showUpload, setShowUpload] = useState(false);
  const [newImageFiles, setNewImageFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const pending = useRef(false);
  const uploadPending = useRef(false);
  const skuManuallyEdited = useRef(Boolean(record));
  const formBusy = busy || uploading;
  const needsUpload = (resource === 'products' && !record) || (resource === 'images' && (!record || mode === 'file'));
  const missing = fields.filter(field => field.type === 'relation' && field.required && !lookups[field.source]?.length);

  function computeSku(colorId, sizeId) {
    const color = (lookups.colors || []).find(c => String(c.MaMau) === String(colorId));
    const size = (lookups.sizes || []).find(s => String(s.MaKichCo) === String(sizeId));
    if (!color || !size) return '';
    return buildVariantSku(selectedProduct?.MaHang, color.TenMau, size.TenKichCo);
  }

  function change(key, value) {
    setValues(current => {
      const next = { ...current, [key]: value };
      if (resource === 'variants' && !record && !mode) {
        if (key === 'SKU') {
          skuManuallyEdited.current = Boolean(String(value || '').trim());
        } else if ((key === 'MaMau' || key === 'MaKichCo') && (!skuManuallyEdited.current || !String(current.SKU || '').trim())) {
          const generated = computeSku(next.MaMau, next.MaKichCo);
          if (generated) next.SKU = generated;
        }
      }
      return next;
    });
  }

  async function handleGenerateProductCode() {
    if (!onGenerateCode || generatingCode || formBusy) return;
    setGeneratingCode(true);
    setError(null);
    try {
      const code = await onGenerateCode(values.MaDanhMuc);
      if (code) setValues(current => ({ ...current, MaHang: code }));
    } catch (failure) {
      setError(failure);
    } finally {
      setGeneratingCode(false);
    }
  }

  function handleGenerateSku() {
    const generated = computeSku(values.MaMau, values.MaKichCo);
    if (!generated) {
      setError(new Error('Vui lòng chọn Màu sắc và Kích cỡ trước khi tạo mã SKU.'));
      return;
    }
    skuManuallyEdited.current = false;
    setError(null);
    setValues(current => ({ ...current, SKU: generated }));
  }
  async function uploadNewImage() {
    if (uploadPending.current || pending.current || formBusy) return;
    uploadPending.current = true; setUploading(true); setUploadError(''); setUploadNotice('');
    try {
      if (!newImageFiles.length) throw new Error('Hãy chọn một ảnh từ máy.');
      const image = await onUploadImage(newImageFiles[0]);
      change('MaAnhSanPham', image.MaAnhSanPham);
      setNewImageFiles([]); setShowUpload(false);
      setUploadNotice(`Đã tải và chọn ảnh #${image.MaAnhSanPham}. Bạn có thể lưu biến thể.`);
      setError(null);
    } catch (failure) { setUploadError(failure.message); }
    finally { uploadPending.current = false; setUploading(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (pending.current || formBusy || uploadPending.current) return;
    pending.current = true; setError(null);
    try {
      if (newImageFiles.length) throw new Error('Hãy tải ảnh mới lên hoặc bỏ ảnh đã chọn trước khi lưu biến thể.');
      const data = toPayload(config, values, record, mode);
      const payload = needsUpload ? multipartPayload(data, files, mode === 'file', confirmed) : data;
      await onSave(payload);
    } catch (failure) {
      setError(failure);
      if (failure.errorKey === 'IMAGE_IN_USE_CONFIRMATION_REQUIRED') { setAffected(failure.details?.SoBienTheSuDung || 1); setConfirmed(false); }
    } finally { pending.current = false; }
  }
  const title = mode ? config.actions[mode].label : `${record ? 'Sửa' : 'Thêm'} ${config.label.toLowerCase()}`;
  return <Modal title={title} busy={formBusy} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="modal-body-custom">
        {error && <div className="alert alert-danger" role="alert">{error.message}
          {error.errors && <ul className="mb-0">{Object.entries(error.errors).map(([key, message]) => <li key={key}>{message}</li>)}</ul>}
          {error.errorKey === 'STALE_VERSION' && <button type="button" className="btn btn-sm btn-outline-danger mt-2" disabled={formBusy} onClick={onReload}>Tải lại bản mới</button>}
        </div>}
        {missing.length > 0 && <div className="alert alert-warning">{missing.some(field => field.source === 'images') ? <>Sản phẩm chưa có ảnh đang sử dụng. Bạn có thể tải ảnh mới ngay bên dưới. <button type="button" className="btn btn-sm btn-outline-primary" disabled={formBusy} onClick={onImages}>Quản lý ảnh sản phẩm</button></> : `Hãy tạo ${missing.map(field => resources[field.source].label.toLowerCase()).join(', ')} trước.`}</div>}
        <fieldset disabled={formBusy} className="row g-3">
          {fields.map(field => {
            const id = `field-${field.key}`;
            let options = lookups[field.source] || [];
            if (field.key === 'MaDanhMucCha') options = parentOptions(options, record?.MaDanhMuc);
            if (field.source === 'images') return <div className="col-12" key={field.key}>
              <label className="form-label" htmlFor={id}>{field.label} <span className="required">*</span></label>
              <select id={id} className="form-select" required value={values[field.key]} onChange={event => change(field.key, event.target.value)}>
                <option value="">Chọn ảnh có sẵn</option>{options.map(row => <option key={row.MaAnhSanPham} value={row.MaAnhSanPham}>Ảnh #{row.MaAnhSanPham} · Thứ tự {row.ThuTu}</option>)}
              </select>
              <div className="image-options" role="group" aria-label="Ảnh có sẵn của sản phẩm">{options.map(row => <button type="button" key={row.MaAnhSanPham} className={String(values.MaAnhSanPham) === String(row.MaAnhSanPham) ? 'selected' : ''} aria-pressed={String(values.MaAnhSanPham) === String(row.MaAnhSanPham)} aria-label={`Chọn ảnh #${row.MaAnhSanPham}`} onClick={() => change(field.key, row.MaAnhSanPham)}><img src={row.DuongDan} alt={`Ảnh #${row.MaAnhSanPham}`} /><span>#{row.MaAnhSanPham}</span></button>)}</div>
              <small className="field-hint">Chỉ chọn ảnh đang sử dụng của sản phẩm này. Một ảnh có thể dùng cho nhiều biến thể.</small>
              {onUploadImage && <div className="inline-image-upload">
                <button type="button" className="btn btn-outline-primary btn-sm" aria-expanded={showUpload} onClick={() => { setShowUpload(value => !value); setNewImageFiles([]); setUploadError(''); }}><i className={`bi bi-${showUpload ? 'x-lg' : 'upload'}`} /> {showUpload ? 'Hủy chọn ảnh mới' : 'Tải ảnh mới'}</button>
                {showUpload && <div className="mt-3">
                  <ImagePicker files={newImageFiles} onChange={selected => { setNewImageFiles(selected); setUploadError(''); }} single label="Chọn ảnh mới cho sản phẩm" help="JPG, PNG hoặc WebP · Tối đa 5 MiB. Nhấn Tải ảnh lên và chọn để dùng ảnh này cho biến thể." />
                  <button type="button" className="btn btn-primary btn-sm mt-2" disabled={formBusy || !newImageFiles.length} onClick={uploadNewImage}>{uploading ? 'Đang tải ảnh…' : 'Tải ảnh lên và chọn'}</button>
                </div>}
                {uploadError && <div className="alert alert-danger mt-2" role="alert">{uploadError}</div>}
                {uploadNotice && <div className="alert alert-success mt-2" role="status">{uploadNotice}</div>}
                <small className="field-hint">Ảnh đã tải lên được giữ trong thư viện sản phẩm, kể cả khi bạn hủy lưu biến thể.</small>
              </div>}
            </div>;
            const isRequired = field.required && !(field.optionalOnCreate && !record);
            const isCodeField = field.key === 'MaHang' || field.key === 'SKU';
            const props = {
              id,
              name: field.key,
              required: isRequired,
              value: values[field.key],
              onChange: event => change(field.key, event.target.value),
              'aria-invalid': Boolean(error?.errors?.[field.key]),
              maxLength: field.maxLength,
              ...(isCodeField ? { autoComplete: 'off' } : {}),
            };
            const showGenerateBtn = (field.key === 'MaHang' && !mode && Boolean(onGenerateCode)) || (field.key === 'SKU' && !mode);
            const inputElement = field.type === 'relation' ? <select {...props} className="form-select"><option value="">{isRequired ? 'Chọn ' + field.label.toLowerCase() : 'Không chọn (gốc)'}</option>{options.map(row => <option key={row[resources[field.source].pk]} value={row[resources[field.source].pk]}>{optionLabel(field.source, row)}</option>)}</select>
              : field.type === 'select' ? <select {...props} className="form-select">{field.options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
                : field.type === 'textarea' ? <textarea {...props} className="form-control" rows={4} />
                  : <input {...props} className="form-control" type={field.type === 'integer' ? 'number' : 'text'} min={field.type === 'integer' ? 0 : undefined} max={field.type === 'integer' ? 2147483647 : undefined} step={field.type === 'integer' ? 1 : undefined} inputMode={['money', 'integer'].includes(field.type) ? 'numeric' : undefined} pattern={field.pattern} />;
            return <div key={field.key} className={field.type === 'textarea' ? 'col-12' : 'col-md-6'}>
              {field.type === 'boolean' ? <label className="check-card"><input type="checkbox" className="form-check-input" checked={values[field.key] === true || values[field.key] === 1} onChange={event => change(field.key, event.target.checked)} /><span>{field.label}</span></label> : <>
                <label className="form-label" htmlFor={id}>{field.label}{isRequired && <span className="required"> *</span>}</label>
                {showGenerateBtn ? (
                  <div className="input-group">
                    {inputElement}
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      disabled={formBusy || generatingCode}
                      onClick={field.key === 'MaHang' ? handleGenerateProductCode : handleGenerateSku}
                    >
                      {generatingCode && field.key === 'MaHang' ? 'Đang tạo…' : 'Tạo mã'}
                    </button>
                  </div>
                ) : inputElement}
                {field.hint && <small className="field-hint">{field.hint}</small>}
              </>}
            </div>;
          })}
          {needsUpload && <div className="col-12"><ImagePicker files={files} onChange={setFiles} single={mode === 'file'} current={record?.DuongDan} /></div>}
          {mode === 'file' && affected > 0 && <div className="col-12"><label className="confirmation-card"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} required /> Tôi xác nhận thay ảnh cho {affected} biến thể đang dùng ảnh này.</label></div>}
        </fieldset>
        {resource === 'variants' && mode !== 'stock' && (
          <div className="d-flex align-items-center justify-content-between gap-2 mt-3 pt-2 border-top">
            <span className="field-hint m-0">{record ? `Tồn kho hiện tại: ${record.SoLuongTon}.` : 'Biến thể mới khởi tạo với tồn kho bằng 0.'}</span>
            {record && onAdjustStock && (
              <button type="button" className="btn btn-outline-primary btn-sm" disabled={formBusy} onClick={onAdjustStock}>
                <i className="bi bi-box-seam me-1" />Điều chỉnh số lượng tồn
              </button>
            )}
          </div>
        )}
      </div>
      <div className="modal-footer-custom"><button type="button" className="btn btn-light" disabled={formBusy} onClick={onClose}>Hủy</button><button type="submit" className="btn btn-primary" disabled={formBusy || missing.length > 0 || newImageFiles.length > 0}>{uploading ? 'Đang tải ảnh…' : busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div>
    </form>
  </Modal>;
}
