import { categoryLevels } from '@admin/utils/resources';

export default function CategoryPicker({ categories, value, disabled, onChange }) {
  const levels = categoryLevels(categories, value);
  return <div className="category-picker">
    {levels.map((level, index) => <div key={level.parent?.MaDanhMuc ?? 'root'}>
      <label htmlFor={`scope-category-${index}`}>{level.parent ? `Danh mục con của ${level.parent.TenDanhMuc}` : 'Danh mục sản phẩm'}</label>
      <select id={`scope-category-${index}`} className="form-select" disabled={disabled} value={level.value} onChange={event => onChange(event.target.value || (level.parent ? String(level.parent.MaDanhMuc) : ''))}>
        <option value="">{level.parent ? 'Chọn danh mục con' : 'Chọn danh mục sản phẩm'}</option>
        {level.options.map(row => <option key={row.MaDanhMuc} value={row.MaDanhMuc}>{row.TenDanhMuc}</option>)}
      </select>
    </div>)}
  </div>;
}
