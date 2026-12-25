import { useEffect, useId, useState } from 'react';
import { validateFiles } from '@admin/utils/resources';
export function isImageLocation(value) {
  return typeof value === 'string' && /^(https?:\/\/|\/(?!\/))/i.test(value.trim()) && !value.includes('\\');
}
export default function ImagePicker({ files, onChange, single = false, current, label, help }) {
  const id = useId();
  const [previews, setPreviews] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);
  function choose(event) {
    const selected = Array.from(event.target.files || []);
    if (!selected.length) return;
    try { validateFiles(selected, single); setError(''); onChange(selected); }
    catch (failure) { setError(failure.message); }
    event.target.value = '';
  }
  return <div className="image-picker">
    <label className="form-label" htmlFor={id}>{label || (single ? 'Chọn ảnh thay thế' : 'Chọn ảnh từ máy')} <span className="required">*</span></label>
    <input id={id} className="form-control" type="file" accept="image/jpeg,image/png,image/webp" multiple={!single} onChange={choose} aria-describedby={`${id}-help`} />
    <small id={`${id}-help`} className="field-hint">{help || <>JPG, PNG hoặc WebP · Tối đa 5 MiB/ảnh · {single ? 'Đúng 1 ảnh' : 'Từ 1 đến 10 ảnh'}. Ảnh được gửi cùng thông tin khi nhấn Lưu.</>}</small>
    {error && <div className="alert alert-danger mt-2" role="alert">{error}</div>}
    {current && !files.length && isImageLocation(current) && <img className="upload-preview" src={current} alt="Ảnh hiện tại" />}
    <div className="upload-grid">{files.map((file, index) => <figure key={`${file.name}-${index}`}>
      {previews[index] && <img src={previews[index]} alt={`Xem trước ${file.name}`} />}
      <figcaption>{file.name}<button type="button" className="icon-button" aria-label={`Bỏ ảnh ${file.name}`} onClick={() => onChange(files.filter((_, i) => i !== index))}><i className="bi bi-x-lg" /></button></figcaption>
    </figure>)}</div>
  </div>;
}
