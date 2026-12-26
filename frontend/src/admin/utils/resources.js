const text = (key, label, maxLength, extra = {}) => ({ key, label, type: 'text', maxLength, required: true, ...extra });
const relation = (key, label, source, required = true) => ({ key, label, type: 'relation', source, required });
const flag = (key, label, value = false) => ({ key, label, type: 'boolean', default: value });
const integer = (key, label, value = 0) => ({ key, label, type: 'integer', default: value, required: true });
const status = { key: 'TrangThai', label: 'Trạng thái', type: 'select', required: true, default: 'DANG_BAN', options: [['DANG_BAN', 'Đang bán'], ['NGUNG_BAN', 'Ngừng bán']] };
const visibility = flag('DangHienThi', 'Đang hiển thị', true);
const selling = flag('DangBan', 'Đang bán', true);
const active = flag('DangSuDung', 'Đang sử dụng', true);
const image = relation('MaAnhSanPham', 'Ảnh của biến thể', 'images');
const threshold = integer('NguongCanhBao', 'Ngưỡng cảnh báo tồn', 5);
const stockQuantity = integer('SoLuongTon', 'Số lượng tồn kho', 0);
const stockReason = text('LyDo', 'Lý do điều chỉnh', 255, { required: false, hint: 'Ví dụ: Nhập thêm hàng, kiểm kê kho…' });

export function normalizeCodeToken(value) {
  return String(value || '')
    .replace(/[Đđ]/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
}

export function buildVariantSku(productCode, colorName, sizeName) {
  return [productCode, colorName, sizeName]
    .map(normalizeCodeToken)
    .filter(Boolean)
    .join('-')
    .slice(0, 60);
}

// Resource schemas & actions for Admin Portal
export const resources = {
  products: {
    label: 'Sản phẩm', pk: 'MaSanPham', name: 'TenSanPham', icon: 'box-seam', search: 'Tên sản phẩm hoặc mã hàng',
    description: 'Tạo sản phẩm cùng ảnh, quản lý thông tin và trạng thái bán.',
    fields: [
      relation('MaDanhMuc', 'Danh mục', 'categories'),
      text('MaHang', 'Mã hàng', 40, { optionalOnCreate: true, hint: 'Để trống để hệ thống tự sinh theo danh mục (vd: AT-0001) hoặc bấm Tạo mã.' }),
      text('TenSanPham', 'Tên sản phẩm', 180),
      text('MoTa', 'Mô tả', 20000, { type: 'textarea', required: false }),
    ],
    createExtra: [status], actions: { status: { label: 'Trạng thái bán', fields: [status] } },
    columns: ['TenSanPham', 'MaHang', 'TongTonKho', 'MaDanhMuc', 'TrangThai', 'NgayTao'], filters: ['MaDanhMuc', 'TrangThai'],
  },
  categories: {
    label: 'Danh mục', pk: 'MaDanhMuc', name: 'TenDanhMuc', icon: 'diagram-3', search: 'Tên danh mục',
    description: 'Phân loại sản phẩm theo cây danh mục và điều chỉnh hiển thị.',
    fields: [text('TenDanhMuc', 'Tên danh mục', 100), relation('MaDanhMucCha', 'Danh mục cha', 'categories', false)],
    createExtra: [visibility], actions: { visibility: { label: 'Ẩn / hiện', fields: [visibility] } },
    columns: ['TenDanhMuc', 'MaDanhMucCha', 'DangHienThi'], filters: ['DangHienThi', 'MaDanhMucCha'],
  },
  colors: {
    label: 'Màu sắc', pk: 'MaMau', name: 'TenMau', icon: 'palette', search: 'Tên màu',
    description: 'Bảng màu dùng cho các biến thể sản phẩm.',
    fields: [text('TenMau', 'Tên màu', 60), text('MaHex', 'Mã màu HEX', 7, { required: false, pattern: '#[0-9a-fA-F]{6}', hint: 'Ví dụ: #FF0000. Có thể để trống.' })],
    columns: ['TenMau', 'MaHex'], filters: [],
  },
  sizes: {
    label: 'Kích cỡ', pk: 'MaKichCo', name: 'TenKichCo', icon: 'rulers', search: 'Tên kích cỡ',
    description: 'Quản lý kích cỡ và thứ tự hiển thị.',
    fields: [text('TenKichCo', 'Tên kích cỡ', 30), integer('ThuTu', 'Thứ tự')],
    columns: ['TenKichCo', 'ThuTu'], filters: [],
  },
  variants: {
    label: 'Biến thể', pk: 'MaBienThe', name: 'SKU', icon: 'boxes', search: 'Mã SKU', scoped: true,
    description: 'Chọn danh mục, rồi chọn sản phẩm để quản lý biến thể và điều chỉnh tồn kho.',
    fields: [relation('MaMau', 'Màu sắc', 'colors'), relation('MaKichCo', 'Kích cỡ', 'sizes'), text('SKU', 'SKU', 60), text('GiaBan', 'Giá bán (₫)', 18, { type: 'money', default: '0', pattern: '[0-9]{1,18}' })],
    createExtra: [image, threshold, selling],
    actions: {
      stock: { label: 'Điều chỉnh tồn kho', fields: [stockQuantity, stockReason] },
      image: { label: 'Đổi ảnh', fields: [image] },
      status: { label: 'Trạng thái bán', fields: [selling] },
      threshold: { label: 'Ngưỡng tồn', fields: [threshold] },
    },
    columns: ['SKU', 'MaAnhSanPham', 'MaMau', 'MaKichCo', 'GiaBan', 'SoLuongTon', 'NguongCanhBao', 'DangBan'], filters: ['MaMau', 'MaKichCo', 'DangBan'],
  },
  images: {
    label: 'Ảnh sản phẩm', pk: 'MaAnhSanPham', name: 'MaAnhSanPham', icon: 'images', scoped: true,
    description: 'Chọn danh mục, rồi chọn sản phẩm để thêm ảnh, thay nội dung hoặc ngừng sử dụng ảnh.',
    fields: [], actions: { file: { label: 'Thay file ảnh', fields: [] }, status: { label: 'Trạng thái sử dụng', fields: [active] } },
    columns: ['DuongDan', 'ThuTu', 'DangSuDung'], filters: ['DangSuDung'],
  },
};
export function formFields(config, record, mode = '') {
  return mode ? config.actions[mode].fields : [...config.fields, ...(!record ? config.createExtra || [] : [])];
}
export const fieldFor = (config, key) => [...config.fields, ...(config.createExtra || []), ...Object.values(config.actions || {}).flatMap(action => action.fields)].find(field => field.key === key);
export function initialValues(config, record, mode = '') {
  return Object.fromEntries(formFields(config, record, mode).map(field => [field.key, record?.[field.key] ?? field.default ?? '']));
}
export function toPayload(config, values, record, mode = '') {
  const payload = {};
  for (const field of formFields(config, record, mode)) {
    const raw = values[field.key];
    let value = typeof raw === 'string' ? raw.trim() : raw;
    const isRequired = field.required && !(field.optionalOnCreate && !record);
    if (isRequired && (value === '' || value == null)) throw new Error(`Vui lòng nhập ${field.label.toLowerCase()}.`);
    if (field.type === 'boolean') {
      if (![true, false, 0, 1].includes(value)) throw new Error(`${field.label} không hợp lệ.`);
      value = value === true || value === 1;
    } else if (value === '' && !isRequired) value = null;
    else if (field.type === 'integer' || field.type === 'relation') {
      if (!/^\d+$/.test(String(value))) throw new Error(`${field.label} phải là số nguyên hợp lệ.`);
      value = Number(value);
      if (!Number.isSafeInteger(value) || value < (field.type === 'relation' ? 1 : 0) || value > 2147483647) throw new Error(`${field.label} phải là số nguyên hợp lệ.`);
    } else if (field.type === 'money') {
      if (typeof value !== 'string' || !/^\d{1,18}$/.test(value)) throw new Error('Giá bán phải là chuỗi số nguyên không âm, tối đa 18 chữ số.');
    }
    if (value != null && field.maxLength && [...String(value)].length > field.maxLength) throw new Error(`${field.label} tối đa ${field.maxLength} ký tự.`);
    if (value != null && field.pattern && !new RegExp(`^(?:${field.pattern})$`).test(value)) throw new Error(`${field.label} không đúng định dạng.`);
    if (field.options && !field.options.some(([key]) => key === value)) throw new Error(`${field.label} không hợp lệ.`);
    payload[field.key] = value;
  }
  if (config.pk === 'MaBienThe' && record) payload.PhienBan = record.PhienBan;
  return payload;
}
export function validateFiles(files, single = false) {
  if (!files?.length || (single && files.length !== 1)) throw new Error(single ? 'Chọn đúng một ảnh thay thế.' : 'Phải chọn ít nhất một ảnh.');
  if (files.length > 10) throw new Error('Chỉ chọn tối đa 10 ảnh mỗi lần.');
  for (const file of files) if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error('Mỗi ảnh phải là JPG, PNG hoặc WebP, dung lượng từ 1 byte đến 5 MiB.');
}
export function multipartPayload(data, files, single = false, confirmed = false) {
  validateFiles(files, single);
  const body = new FormData();
  for (const [key, value] of Object.entries(data)) if (value != null) body.append(key, String(value));
  for (const file of files) body.append(single ? 'image' : 'images', file);
  if (confirmed) body.append('XacNhanAnhHuong', 'true');
  return body;
}
export function categoryLevels(categories, selectedId) {
  const byId = new Map(categories.map(row => [String(row.MaDanhMuc), row]));
  const path = [];
  const visited = new Set();
  let current = byId.get(String(selectedId));
  while (current && !visited.has(String(current.MaDanhMuc))) {
    visited.add(String(current.MaDanhMuc));
    path.unshift(current);
    current = current.MaDanhMucCha == null ? null : byId.get(String(current.MaDanhMucCha));
  }
  const levels = [{ parent: null, value: path[0] ? String(path[0].MaDanhMuc) : '', options: categories.filter(row => row.MaDanhMucCha == null) }];
  for (let i = 0; i < path.length; i++) {
    const parent = path[i];
    const options = categories.filter(row => String(row.MaDanhMucCha) === String(parent.MaDanhMuc));
    if (options.length) levels.push({ parent, value: path[i + 1] ? String(path[i + 1].MaDanhMuc) : '', options });
  }
  return levels;
}
export function parentOptions(categories, currentId) {
  if (currentId == null) return categories;
  const excluded = new Set([currentId]);
  let changed;
  do {
    changed = false;
    for (const category of categories) if (excluded.has(category.MaDanhMucCha) && !excluded.has(category.MaDanhMuc)) { excluded.add(category.MaDanhMuc); changed = true; }
  } while (changed);
  return categories.filter(category => !excluded.has(category.MaDanhMuc));
}
