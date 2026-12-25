import test from 'node:test';
import assert from 'node:assert/strict';
import { resources, initialValues, formFields, toPayload, parentOptions, categoryLevels, multipartPayload, validateFiles, buildVariantSku } from '../src/admin/utils/resources.js';
import { listAll, listRecords, saveRecord, deleteRecord, resourcePath, orderSizes, uploadProductImage } from '../src/admin/services/adminApi.js';

test('category picker reveals only children of the selected branch and restores deep links', () => {
  const categories = [
    { MaDanhMuc: 1, MaDanhMucCha: null, TenDanhMuc: 'Áo' },
    { MaDanhMuc: 2, MaDanhMucCha: 1, TenDanhMuc: 'Áo Thun' },
    { MaDanhMuc: 3, MaDanhMucCha: 2, TenDanhMuc: 'Áo Thun Nam' },
    { MaDanhMuc: 4, MaDanhMucCha: null, TenDanhMuc: 'Quần' },
    { MaDanhMuc: 5, MaDanhMucCha: 4, TenDanhMuc: 'Quần Jean' },
  ];
  const initial = categoryLevels(categories, '');
  assert.equal(initial.length, 1);
  assert.deepEqual(initial[0].options.map(row => row.MaDanhMuc), [1, 4]);
  const shirts = categoryLevels(categories, '1');
  assert.deepEqual(shirts.map(level => level.value), ['1', '']);
  assert.deepEqual(shirts[1].options.map(row => row.MaDanhMuc), [2]);
  const deepLink = categoryLevels(categories, '3');
  assert.deepEqual(deepLink.map(level => level.value), ['1', '2', '3']);
  const trousers = categoryLevels(categories, '4');
  assert.deepEqual(trousers.map(level => level.value), ['4', '']);
  assert.deepEqual(trousers[1].options.map(row => row.MaDanhMuc), [5]);
});

test('product create includes approved fields; edit cannot change state, dates or try-on flags', () => {
  const config = resources.products;
  const values = { ...initialValues(config), MaDanhMuc: '7', MaHang: ' AO001 ', TenSanPham: ' Áo ', HoTroThuDo: true, NgayTao: 'bad' };
  assert.deepEqual(toPayload(config, values), { MaDanhMuc: 7, MaHang: 'AO001', TenSanPham: 'Áo', MoTa: null, TrangThai: 'DANG_BAN' });
  assert.deepEqual(toPayload(config, { ...values, MaHang: '' }), { MaDanhMuc: 7, MaHang: null, TenSanPham: 'Áo', MoTa: null, TrangThai: 'DANG_BAN' });
  assert.deepEqual(toPayload(config, values, { MaSanPham: 8 }), { MaDanhMuc: 7, MaHang: 'AO001', TenSanPham: 'Áo', MoTa: null });
  assert.deepEqual(toPayload(config, { TrangThai: 'NGUNG_BAN' }, { MaSanPham: 8 }, 'status'), { TrangThai: 'NGUNG_BAN' });
  assert.equal(buildVariantSku('AoThun0122', 'Trắng', 'L'), 'AOTHUN0122-TRANG-L');
  assert.equal(buildVariantSku('AT-0001', 'Đỏ Đô', 'XL'), 'AT0001-DODO-XL');
});
test('variant creation requires an existing image and never sends stock or owner IDs', () => {
  const config = resources.variants;
  const values = { ...initialValues(config), MaMau: '2', MaKichCo: '3', SKU: 'AO001-DEN-M', GiaBan: '999999999999999999', SoLuongTon: 99, MaSanPham: 8 };
  assert.throws(() => toPayload(config, values), /ảnh/);
  const payload = toPayload(config, { ...values, MaAnhSanPham: '9' });
  assert.deepEqual(payload, { MaMau: 2, MaKichCo: 3, SKU: 'AO001-DEN-M', GiaBan: '999999999999999999', MaAnhSanPham: 9, NguongCanhBao: 5, DangBan: true });
  assert.equal(Object.hasOwn(payload, 'SoLuongTon'), false);
  assert.equal(Object.hasOwn(payload, 'MaSanPham'), false);
});
test('variant edits keep each mutation on its dedicated endpoint with the current version', () => {
  const config = resources.variants;
  const record = { MaBienThe: 7, MaMau: 2, MaKichCo: 3, SKU: 'OLD', GiaBan: '0', SoLuongTon: 5, MaAnhSanPham: 9, NguongCanhBao: 0, DangBan: false, PhienBan: 4 };
  assert.deepEqual(toPayload(config, initialValues(config, record), record), { MaMau: 2, MaKichCo: 3, SKU: 'OLD', GiaBan: '0', PhienBan: 4 });
  assert.deepEqual(toPayload(config, { MaAnhSanPham: '10', SKU: 'not sent' }, record, 'image'), { MaAnhSanPham: 10, PhienBan: 4 });
  assert.deepEqual(toPayload(config, { DangBan: false }, record, 'status'), { DangBan: false, PhienBan: 4 });
  assert.deepEqual(toPayload(config, { NguongCanhBao: 0 }, record, 'threshold'), { NguongCanhBao: 0, PhienBan: 4 });
});
test('category visibility, nullable parent and excluded descendants match the new contract', () => {
  const config = resources.categories;
  const record = { MaDanhMuc: 1, TenDanhMuc: 'Áo', MaDanhMucCha: null, DangHienThi: false };
  assert.deepEqual(toPayload(config, initialValues(config, record), record), { TenDanhMuc: 'Áo', MaDanhMucCha: null });
  assert.deepEqual(toPayload(config, { DangHienThi: false }, record, 'visibility'), { DangHienThi: false });
  const rows = [{ MaDanhMuc: 3, MaDanhMucCha: 2 }, { MaDanhMuc: 2, MaDanhMucCha: 1 }, record, { MaDanhMuc: 4, MaDanhMucCha: null }];
  assert.deepEqual(parentOptions(rows, 1).map(row => row.MaDanhMuc), [4]);
});
test('validation rejects rounded prices, invalid integers, blank names and bad colors', () => {
  assert.throws(() => toPayload(resources.sizes, { TenKichCo: 'M', ThuTu: '1.2' }));
  assert.throws(() => toPayload(resources.sizes, { TenKichCo: 'M', ThuTu: -1 }));
  assert.throws(() => toPayload(resources.sizes, { TenKichCo: 'M', ThuTu: '12abc' }));
  assert.throws(() => toPayload(resources.colors, { TenMau: ' ', MaHex: '' }));
  assert.throws(() => toPayload(resources.colors, { TenMau: 'Đỏ', MaHex: '#XYZ123' }));
  assert.throws(() => toPayload(resources.variants, { MaMau: 1, MaKichCo: 1, SKU: 'X', GiaBan: 999999999999999999 }, { PhienBan: 0 }));
  assert.equal(toPayload(resources.colors, { TenMau: 'Đỏ', MaHex: '' }).MaHex, null);
  assert.throws(() => toPayload(resources.categories, { DangHienThi: 'false' }, {}, 'visibility'));
});
test('multipart sends product data and all images in one request, no manual content type', async t => {
  const files = [new File(['png-one'], 'a.png', { type: 'image/png' }), new File(['png-two'], 'b.png', { type: 'image/png' })];
  const body = multipartPayload({ MaDanhMuc: 1, MaHang: 'A', TenSanPham: 'Áo', MoTa: null }, files);
  assert.deepEqual(body.getAll('images'), files);
  assert.equal(body.get('MaDanhMuc'), '1');
  assert.equal(body.has('MoTa'), false);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/admin/products');
    assert.equal(options.method, 'POST');
    assert.equal(options.body, body);
    assert.equal(options.headers['Content-Type'], undefined);
    return Response.json({ errCode: 0, data: { MaSanPham: 1, Anhs: [{ MaAnhSanPham: 1 }, { MaAnhSanPham: 2 }] } }, { status: 201 });
  });
  assert.equal((await saveRecord('products', null, body)).data.Anhs.length, 2);
});
test('image replacement uses one image and explicit impact confirmation', () => {
  const file = new File(['png'], 'a.png', { type: 'image/png' });
  assert.deepEqual(formFields(resources.images, {}, 'file'), []);
  const body = multipartPayload({}, [file], true, true);
  assert.equal(body.get('image'), file);
  assert.equal(body.get('XacNhanAnhHuong'), 'true');
  assert.equal(body.has('images'), false);
  assert.equal(body.has('DuongDan'), false);
  assert.throws(() => multipartPayload({}, [file, file], true));
  assert.throws(() => multipartPayload({}, []));
  assert.throws(() => validateFiles(Array(11).fill(file)));
  assert.throws(() => validateFiles([new File(['svg'], 'a.svg', { type: 'image/svg+xml' })]));
  assert.throws(() => validateFiles([new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })]));
});
test('inline variant image upload uses the selected product image API and returns the new choice', async t => {
  const calls = [];
  const file = new File(['png'], 'new.png', { type: 'image/png' });
  const image = { MaAnhSanPham: 42, MaSanPham: 9, DuongDan: '/uploads/products/new.png', DangSuDung: true, ThuTu: 1 };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url);
    assert.equal(url, '/api/admin/products/9/images');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], undefined);
    assert.deepEqual(options.body.getAll('images'), [file]);
    assert.deepEqual([...options.body.keys()], ['images']);
    return Response.json({ errCode: 0, data: { Anhs: [image] } }, { status: 201 });
  });
  assert.deepEqual(await uploadProductImage(9, file), image);
  assert.equal(calls.length, 1); // Upload must not submit an unfinished variant.
  await assert.rejects(uploadProductImage(9, null), /ảnh/);
  assert.equal(calls.length, 1);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ errCode: 422, errMessage: 'Ảnh không hợp lệ', errorKey: 'INVALID_IMAGE' }, { status: 422 }));
  await assert.rejects(uploadProductImage(9, file), error => error.errorKey === 'INVALID_IMAGE');
});

test('scoped resources cannot produce requests without a product', () => {
  assert.equal(resourcePath('variants', 9), 'products/9/variants');
  assert.equal(resourcePath('images', '4'), 'products/4/images');
  assert.throws(() => resourcePath('variants', ''));
  assert.throws(() => resourcePath('images', '1/variants'));
});
test('lookup pagination uses meta; search uses q and preserves false', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page')) || 1;
    return Response.json({ errCode: 0, data: [{ MaAnhSanPham: page }], meta: { totalPages: 2 } });
  });
  assert.deepEqual(await listAll('products/1/images', undefined, { selectable: true }), [{ MaAnhSanPham: 1 }, { MaAnhSanPham: 2 }]);
  assert.match(calls[1].url, /selectable=true&page=2&limit=100/);
  await listRecords('products/1/variants', { DangBan: false, q: 'áo', empty: '' });
  assert.equal(calls[2].url, '/api/admin/products/1/variants?DangBan=false&q=%C3%A1o');
});
test('status, versioned deletion and size order use separate endpoints', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => { calls.push({ url, options }); return Response.json({ errCode: 0, data: null }); });
  await saveRecord('products/2/variants', 7, { DangBan: false, PhienBan: 0 }, 'status');
  assert.equal(calls[0].url, '/api/admin/products/2/variants/7/status');
  assert.equal(calls[0].options.method, 'PATCH');
  assert.equal((await deleteRecord('products/2/variants', 7, 0)).data, null);
  assert.equal(calls[1].url, '/api/admin/products/2/variants/7?PhienBan=0');
  await orderSizes([{ MaKichCo: 1, ThuTu: 0 }]);
  assert.equal(calls[2].url, '/api/admin/sizes/order');
});
test('structured API errors retain field errors, confirmation counts and stale versions', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ errCode: 409, errMessage: 'Ảnh đang sử dụng', errorKey: 'IMAGE_IN_USE_CONFIRMATION_REQUIRED', details: { SoBienTheSuDung: 3 } }, { status: 409 }));
  await assert.rejects(saveRecord('products/1/images', 7, {}, 'file'), error => error.errorKey === 'IMAGE_IN_USE_CONFIRMATION_REQUIRED' && error.details.SoBienTheSuDung === 3);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ errCode: 409, errorKey: 'STALE_VERSION' }, { status: 409 }));
  await assert.rejects(deleteRecord('products/1/variants', 7, 0), error => error.status === 409 && error.message.includes('tải lại'));
  t.mock.method(globalThis, 'fetch', async () => Response.json({ errCode: 422, errMessage: 'Giá sai', errors: { GiaBan: 'Không hợp lệ' } }, { status: 422 }));
  await assert.rejects(saveRecord('products/1/variants', 7, {}), error => error.errors.GiaBan === 'Không hợp lệ');
});
test('network failures and non-JSON proxy errors remain actionable', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('network'); });
  await assert.rejects(listRecords('products'), /Không kết nối/);
  t.mock.method(globalThis, 'fetch', async () => new Response('proxy failed', { status: 502 }));
  await assert.rejects(listRecords('products'), error => error.status === 502 && error.message.includes('phản hồi'));
});
