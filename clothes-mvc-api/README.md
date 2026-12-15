 Backend quản lý sản phẩm ADMIN

Node.js + Express 4 + Sequelize 6 + MySQL/MariaDB, theo luồng **route → controller → service → model → database** trong `../BAI_HOC_BACKEND.md` và đặc tả quản lý sản phẩm. Có đủ sáu nhóm: loại sản phẩm, kích cỡ, màu sắc, sản phẩm, ảnh và biến thể.

**Chưa có đăng nhập, JWT, session hoặc phân quyền. `/api/admin` chỉ là nhóm URL, không bảo vệ API.** Dùng cho bài tập/local; cần bổ sung xác thực trước khi triển khai công khai. Express JSON parser, CORS, Multer và phần phục vụ ảnh vẫn là thành phần kỹ thuật; không có middleware nghiệp vụ hoặc middleware xử lý lỗi tập trung.

## Chạy với database hiện có

```powershell
cd E:\STUDY\web_clothes_backend\clothes-mvc-api
npm ci
# Chỉ thực hiện nếu CHƯA có .env:
# Copy-Item .env.example .env
npm start
```

- Bật MySQL trong XAMPP, điền thông tin kết nối trong `.env`. Giữ `.env` riêng của máy, không commit.
- Backend chỉ `authenticate()` trên Sequelize instance dùng chung với model rồi mới mở cổng. Không tự tạo database, bảng, index, migration hoặc dữ liệu mẫu.
- Không có lệnh migrate/seed/sync. Các script tự tạo schema và seed của phiên bản cũ đã được bỏ. `DB_AUTO_SETUP` và `DB_RETRY_MS` còn trong `.env` cũ không còn được dùng.
- Cấu hình hiện tại của máy dùng `HOST=127.0.0.1`, `PORT=8082`, `DB_NAME=clothes_mvc`. Ví dụ `.env.example` dùng cổng 6969; URL phải theo `PORT` thực tế.
- `npm start` dùng nodemon + Babel và tự khởi động lại khi sửa `src` hoặc `.env`; `npm run serve` chạy một tiến trình Babel không theo dõi thay đổi.
- Khi DB lỗi lúc khởi động, tiến trình thoát với mã lỗi và chưa mở cổng. Khi DB lỗi trong request, API trả 503.
- Tài khoản DB cần SELECT/INSERT/UPDATE/DELETE trên sáu bảng; thư mục upload phải ghi được. Không cần quyền DDL để chạy API.

## Chạy giao diện khách hàng và quản trị song song

Giữ một backend API dùng chung ở cổng `8082`; Vite của cả hai giao diện proxy `/api` và `/uploads` về backend này. Mở ba terminal:

```powershell
# Terminal 1
Set-Location E:\STUDY\web_clothes_backend\clothes-mvc-api
npm start

# Terminal 2
Set-Location E:\STUDY\web_clothes_backend\frontend
npm run dev:customer

# Terminal 3
Set-Location E:\STUDY\web_clothes_backend\frontend
npm run dev:admin
```

Mở khách hàng tại `http://127.0.0.1:5173` và quản trị tại `http://127.0.0.1:5174`. Cổng quản trị mở trang đăng nhập quản trị riêng, chỉ chấp nhận tài khoản Quản trị viên hoặc Nhân viên; phiên khách hàng trên cổng này sẽ bị xóa và yêu cầu đăng nhập lại. Đây là hai origin riêng nên mỗi bên đăng nhập riêng. Tách cổng chỉ tách giao diện; API vẫn xác thực vai trò ở backend. Lệnh cũ `npm run dev` vẫn giữ chế độ giao diện gộp để tương thích, không chạy đồng thời với `dev:customer` vì cùng dùng cổng `5173`.

## Thanh toán chuyển khoản ngân hàng

Checkout hỗ trợ COD và chuyển khoản trực tiếp. Khi khách chọn chuyển khoản, hệ thống tạo đơn ở trạng thái `CHO_THANH_TOAN`, hiển thị QR VietQR theo đúng số tiền và mã đơn. Khi SePay gửi webhook biến động số dư vào đúng tài khoản, backend xác minh HMAC/timestamp, ghép nội dung chuyển khoản với mã đơn, cộng dồn các khoản chuyển từng phần và tự chuyển đơn sang `DA_XAC_NHAN` khi nhận đủ tiền. Trang đơn hàng tự làm mới trạng thái định kỳ; không cần khách hoặc admin bấm xác nhận. Cổng checkout Payment Gateway SePay và IPN không còn được sử dụng.

Trong `clothes-mvc-api/.env`, cấu hình các giá trị công khai dùng cho VietQR và secret riêng của webhook:

```dotenv
BANK_TRANSFER_BANK_ID=VCB
BANK_TRANSFER_BANK_NAME=Vietcombank
BANK_TRANSFER_ACCOUNT_NUMBER=0123456789
BANK_TRANSFER_ACCOUNT_NAME=TEN CHU TAI KHOAN
SEPAY_WEBHOOK_SECRET=YOUR_WEBHOOK_HMAC_SECRET
```

Thay các giá trị tài khoản bằng thông tin thật; không commit `.env`. API công khai `GET /api/payments/bank-transfer/config` chỉ trả thông tin tài khoản để tạo QR, tuyệt đối không trả webhook secret. Chuyển khoản bị vô hiệu hóa ở checkout nếu chưa đủ cấu hình tài khoản.

### Thử nghiệm local bằng SePay CLI

Cấu hình webhook SePay cho giao dịch **Tiền vào**, định dạng **JSON**, xác thực **HMAC-SHA256**, rồi lưu secret của webhook vào `SEPAY_WEBHOOK_SECRET`. Chuyển khoản phải có mã đơn (ví dụ `DH20261212-ABC123`) trong nội dung; khách quét QR sẽ được điền sẵn mã này. Với Test mode, chạy:

```powershell
sepay webhook listen --env sandbox --forward localhost:8082/api/payments/sepay/webhook --webhook <WEBHOOK_XID> --events payment_in --forward-retries 0
```

Mô phỏng giao dịch Test mode để kiểm tra việc tự xác nhận; giao dịch sandbox không phải tiền thật. Endpoint kiểm tra chữ ký trên raw body và timestamp (cửa sổ ±5 phút), bỏ qua giao dịch tiền ra/sai tài khoản, chống xử lý trùng theo ID giao dịch và yêu cầu tổng tiền khớp mã đơn đạt ít nhất số tiền cần thanh toán.

Với webhook Live, SePay cần gọi URL HTTPS công khai trỏ tới `/api/payments/sepay/webhook`; localhost chỉ dùng được với CLI Test mode. Áp dụng migration `database/migrations/20261211_add_sepay_webhook_transactions.sql` và `database/migrations/20261212_add_order_matching_to_sepay_transactions.sql` trước khi chạy webhook.

Kiểm tra nhanh:

```powershell
Invoke-RestMethod http://127.0.0.1:8082/api/health
Invoke-RestMethod http://127.0.0.1:8082/api/admin/products
```

Node đã kiểm thử: **20.14.0**. Dependencies được khóa trong `package-lock.json`: Express 4.22.3, Sequelize 6.37.8, mysql2 3.24.6, Multer 2.5.0, Sharp 0.35.5, Babel 7, nodemon 3.1.11. Sharp 0.35.5 hỗ trợ Node >=20.9 theo [hướng dẫn chính thức](https://sharp.pixelplumbing.com/install/); dự án đặt Node >=20.14.0. `npm audit` sau cài đặt: 0 lỗ hổng được báo cáo tại thời điểm kiểm tra.

## Cấu trúc

```text
src/
  config/       config.json, connectDB.js, uploadConfig.js, viewEngine.js
  controllers/  danhMucController.js, kichCoController.js, mauSacController.js,
                sanPhamController.js, anhSanPhamController.js, bienTheController.js
  services/     sáu service tương ứng và serviceSupport.js
  models/       index.js và sáu factory CommonJS theo tên bảng
  route/web.js  toàn bộ route quản trị
  server.js     Express, parser, cấu hình, kiểm tra DB và listen
  app.js        export tương thích cho công cụ/test
  views/        giữ trang EJS giới thiệu đã có
uploads/products/  file đã hoàn tất, không commit
.tmp/products/     file tạm riêng tư, không public, không commit
test/              unit/HTTP test và tích hợp có chế độ chỉ đọc
```

File route cũ `src/routes/catalog.routes.js` đã được thay bằng `src/route/web.js`. API CRUD tiếng Việt cũ `/api/san-pham`, `/api/bien-the`... và API upload rời đã được thay bằng hợp đồng dưới đây. Frontend trong `../frontend` đã được cập nhật để dùng API này; xem README frontend để chạy giao diện.

## Đối chiếu schema

Đã chạy `SHOW CREATE TABLE` trên database hiện có ngày **14/11/2026**. Sáu bảng khớp đặc tả; **không phát hiện khác biệt schema** và không thay đổi cấu trúc/dữ liệu DB để kiểm tra.

| Model | Bảng | Khóa chính |
| --- | --- | --- |
| DanhMuc | danh_muc | MaDanhMuc |
| KichCo | kich_co | MaKichCo |
| MauSac | mau_sac | MaMau |
| SanPham | san_pham | MaSanPham |
| AnhSanPham | anh_san_pham | MaAnhSanPham |
| BienTheSanPham | bien_the_san_pham | MaBienThe |

Tất cả `timestamps: false`. `NgayTao`, `NgayCapNhat` do database quản lý. Ảnh không có `MaMau`. `MaAnhSanPham` của biến thể nullable đúng schema nhưng bắt buộc hợp lệ khi tạo/sửa qua API. FK ghép ảnh–sản phẩm được giữ nguyên; association một cột chỉ phục vụ truy vấn. Giá DECIMAL trả chuỗi, các trường cờ trả boolean.

## Hợp đồng HTTP

Base URL: `http://127.0.0.1:8082/api/admin`.

```json
{ "errCode": 0, "errMessage": "Thành công", "data": {} }
```

Danh sách trả `data: []` và `meta: { page, limit, total, totalPages }`; cây không phân trang. Tạo trả 201, thao tác khác trả 200, xóa trả `data: null`. API thêm nhiều ảnh trả object `{ "Anhs": [...] }`.

```json
{
  "errCode": 422,
  "errMessage": "Phải chọn ảnh đang sử dụng của đúng sản phẩm",
  "errorKey": "INVALID_VARIANT_IMAGE",
  "errors": { "MaAnhSanPham": "Phải chọn ảnh đang sử dụng của đúng sản phẩm" },
  "data": null
}
```

400: JSON/ID/query sai, trường không được phép; 404: tài nguyên không có hoặc không thuộc sản phẩm trên URL; 409: trùng, liên kết, phiên bản cũ hoặc cần xác nhận; 413: vượt giới hạn; 415: MIME/content type sai; 422: validation nghiệp vụ; 500: lỗi bất ngờ; 503: mất kết nối DB. Lỗi không trả SQL/stack/thông tin kết nối. Lỗi khóa đồng thời trả 409 `CONCURRENT_MODIFICATION`, client có thể tải lại rồi thử lại.

- Body thường là `application/json`; tạo sản phẩm, thêm/thay ảnh dùng multipart.
- ID nguyên dương <=2147483647; không chấp nhận `12abc`, âm, thập phân. `ThuTu`, `NguongCanhBao` nguyên không âm <=2147483647. `PhienBan` 0..4294967295.
- JSON boolean chỉ nhận true/false hoặc 0/1. Multipart/query nhận thêm chuỗi `true`, `false`, `1`, `0`.
- Chuỗi được trim, kiểm tra độ dài. Tên bắt buộc không rỗng. `MaHex` null hoặc `#RRGGBB`, chuẩn hóa chữ hoa.
- `GiaBan` phải là chuỗi chữ số 0..999999999999999999, không gửi Number. Cho phép giá 0.
- PATCH chỉ cập nhật trường đã gửi; `null` khác bỏ qua trường. Không cho sửa mã tự sinh, đường dẫn file, tồn kho, ngày hoặc trường thử đồ.
- `page=1`, `limit=20`, tối đa 100. `q` tối đa 180 ký tự, tìm chuỗi con theo collation DB, `%`, `_`, `\` được escape để tìm nghĩa đen. Không nhận tùy ý cột sort.
- Giới hạn JSON 256 KiB; giới hạn trường multipart 256 KiB và tối đa 10 trường thường. `MoTa` là văn bản; không tự render HTML từ giá trị này.

## Danh sách endpoint

Các đường dẫn sau đều nối vào `/api/admin`.

| Method | URL | Đầu vào |
| --- | --- | --- |
| GET | /categories | q, page, limit, DangHienThi, MaDanhMucCha=root hoặc ID |
| GET | /categories/tree | q; giữ các nút tổ tiên của kết quả |
| GET | /categories/:id | Chi tiết |
| POST | /categories | TenDanhMuc, MaDanhMucCha?, DangHienThi? |
| PATCH | /categories/:id | TenDanhMuc?, MaDanhMucCha? |
| PATCH | /categories/:id/visibility | DangHienThi |
| DELETE | /categories/:id | Chỉ khi không có loại con/sản phẩm |
| GET | /sizes | q, page, limit; sắp ThuTu rồi MaKichCo |
| GET | /sizes/:id | Chi tiết |
| POST | /sizes | TenKichCo, ThuTu? |
| PATCH | /sizes/:id | TenKichCo?, ThuTu? |
| PATCH | /sizes/order | items: [{ MaKichCo, ThuTu }]; 1..1000 phần tử |
| DELETE | /sizes/:id | Không có biến thể tham chiếu |
| GET | /colors | q, page, limit |
| GET | /colors/:id | Chi tiết |
| POST | /colors | TenMau, MaHex? |
| PATCH | /colors/:id | TenMau?, MaHex? |
| DELETE | /colors/:id | Không có biến thể tham chiếu |
| GET | /products | q, MaDanhMuc, TrangThai, page, limit; mã giảm dần |
| GET | /products/:productId | Danh mục, tất cả Anhs và BienThes kể cả ngừng dùng/bán |
| POST | /products | Multipart MaDanhMuc, MaHang, TenSanPham, MoTa?, TrangThai?, images |
| PATCH | /products/:productId | MaDanhMuc?, MaHang?, TenSanPham?, MoTa? |
| PATCH | /products/:productId/status | TrangThai: DANG_BAN hoặc NGUNG_BAN |
| DELETE | /products/:productId | Không còn biến thể/tham chiếu ngoài; xóa các ảnh cùng transaction |

Ảnh: tiền tố `/products/:productId/images`.

| Method | Đuôi URL | Đầu vào |
| --- | --- | --- |
| GET | rỗng | DangSuDung, selectable, page, limit |
| GET | /:imageId | Chi tiết và SoBienTheSuDung |
| POST | rỗng | Multipart trường file lặp images; không có trường dữ liệu khác |
| PATCH | /:imageId/file | Multipart đúng một image; XacNhanAnhHuong? |
| PATCH | /:imageId/status | DangSuDung |
| DELETE | /:imageId | Không được tham chiếu; không xóa ảnh đang dùng cuối cùng |

Biến thể: tiền tố `/products/:productId/variants`.

| Method | Đuôi URL | Đầu vào |
| --- | --- | --- |
| GET | rỗng | MaMau, MaKichCo, DangBan, q (SKU), page, limit |
| GET | /:variantId | Chi tiết kèm màu, cỡ, ảnh |
| POST | rỗng | MaMau, MaKichCo, MaAnhSanPham, SKU, GiaBan, NguongCanhBao?, DangBan? |
| PATCH | /:variantId | SKU?, MaMau?, MaKichCo?, GiaBan? và PhienBan |
| PATCH | /:variantId/image | MaAnhSanPham, PhienBan |
| PATCH | /:variantId/status | DangBan, PhienBan |
| PATCH | /:variantId/threshold | NguongCanhBao, PhienBan |
| DELETE | /:variantId | Query PhienBan; chỉ xóa khi tồn kho 0 và không bị tham chiếu |

## Các quy tắc bảo toàn dữ liệu

- Tạo sản phẩm và tất cả ảnh trong cùng transaction. Thiếu ảnh hoặc một file lỗi thì không tạo sản phẩm dở dang. Không cần tạo biến thể cùng lúc.
- Biến thể chỉ chọn ảnh đang dùng thuộc sản phẩm trên URL; không nhận file mới/đường dẫn ảnh. Nhiều biến thể có thể dùng một ảnh. Bản ghi cũ thiếu ảnh vẫn đọc được; muốn sửa phải chọn ảnh hợp lệ qua endpoint `/image` trước.
- Tạo biến thể đặt tồn kho 0 và phiên bản 0. Các API sửa đều so sánh phiên bản, UPDATE với điều kiện mã + sản phẩm + phiên bản, tăng phiên bản bằng biểu thức DB. Xóa cũng kiểm tra phiên bản. Không có API sửa tồn kho.
- `MaHang`, SKU và bộ sản phẩm–màu–cỡ kiểm tra trùng trước, đồng thời dựa vào UNIQUE hiện có để chặn cạnh tranh. Biến thể ngừng bán vẫn chiếm tổ hợp và vẫn tham chiếu ảnh/màu/cỡ.
- Tên danh mục trùng trong cùng cha, tên màu/cỡ trùng được kiểm tra bằng truy vấn DB theo collation. **Schema không có UNIQUE cho các tên này**. Với màu/cỡ, kiểm tra service chưa đảm bảo chống hai lần tạo tên trùng đồng thời; không tự thêm index.
- Sửa cây danh mục khóa toàn bộ dòng theo ID trong transaction rồi kiểm tra nhiều cấp. Không dùng bảng migration làm khóa. Lỗi deadlock/timeout trả 409. Cần chạy ca cạnh tranh trên DB test để kiểm chứng hành vi khóa thực tế.
- Luồng ghi ảnh/biến thể và xóa sản phẩm khóa dòng sản phẩm trước, rồi ảnh theo MaAnhSanPham, rồi biến thể theo MaBienThe. Cùng thứ tự khóa giúp bảo vệ ảnh cuối và tránh chọn ảnh vừa ngừng dùng.
- Ẩn danh mục hoặc ngừng bán sản phẩm không đổi trạng thái con. Bán hiệu lực cần cả sản phẩm DANG_BAN và biến thể DangBan=true.
- Xóa bị FK ngoài phạm vi chặn trả 409 và rollback; không tắt FK, không cascade dữ liệu ngoài sáu bảng.
- Danh sách sản phẩm lấy hasMany bằng truy vấn riêng; count/phân trang không bị nhân. `AnhDaiDien` là ảnh đang dùng theo ThuTu, MaAnhSanPham nhỏ nhất.

## Upload và khôi phục sau sự cố

Env được đọc thực tế: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_DIALECT`, `DB_TIMEZONE`, `PORT`, `HOST`, `CORS_ORIGIN`, `UPLOAD_DIR`, `MAX_IMAGE_BYTES`, `MAX_IMAGE_FILES`, `MAX_IMAGE_PIXELS`.

Mặc định JPEG/PNG/WebP, 5 MiB/file, 10 file/lần thêm, 40 triệu pixel/ảnh. Thay ảnh đúng một file. Không nhận SVG, ảnh động/nhiều khung, file giả MIME hoặc file không giải mã được. Multer giới hạn bộ nhớ từng request; Sharp giải mã và mã hóa lại toàn bộ ảnh, không chỉ kiểm tra đuôi/metadata. Tên UUID do server tạo; không dùng tên file client làm đường dẫn.

`UPLOAD_DIR` tương đối với thư mục backend, mặc định `uploads/products`. `.tmp/products` chứa file đã kiểm tra nhưng chưa hoàn tất; không được đặt UPLOAD_DIR bao trùm thư mục tạm. URL public cố định `/uploads/products/<filename>`.

File chỉ được trả sau khi kiểm tra có dòng DB đã commit trỏ tới URL. File đã copy nhưng transaction chưa commit, file lỗi và file mồ côi không được public. Thay file giữ nguyên MaAnhSanPham. Nếu đang được dùng, API yêu cầu xác nhận:

```json
{
  "errCode": 409,
  "errorKey": "IMAGE_IN_USE_CONFIRMATION_REQUIRED",
  "errMessage": "Ảnh đang được biến thể sử dụng; cần XacNhanAnhHuong=true",
  "details": { "SoBienTheSuDung": 2 },
  "data": null
}
```

Filesystem không có transaction chung với MySQL:

1. Lỗi trước commit và rollback đã xác nhận: dọn các file mới của request.
2. Chỉ dọn file cũ sau commit, và chỉ khi không còn dòng ảnh nào dùng đường dẫn đó. Lỗi dọn dẹp được ghi log; DB đã commit vẫn trả thành công.
3. Nếu mất kết nối khi COMMIT hoặc không xác nhận được rollback: giữ file mới, ghi URL vào log để đối chiếu. Không giả định DB đã rollback và xóa ảnh có thể đã commit.
4. Sau sự cố: dừng các thao tác upload, khôi phục DB, chạy `node -r @babel/register scripts/check-upload-files.js`. Script chỉ đọc và báo file có thể mồ côi, đường dẫn thiếu file, file tạm. Đối chiếu log request và `anh_san_pham.DuongDan` sau khi chắc chắn mọi transaction cũ kết thúc. Chỉ xóa thủ công file đã xác nhận không còn tham chiếu. Script không tự xóa, không sửa DB.

## Request mẫu

Các ID là minh họa; thay bằng ID thật nhận từ response. Đây không phải seed.

```bash
curl -X POST http://localhost:6969/api/admin/products \
  -F 'MaDanhMuc=1' -F 'MaHang=AO001' -F 'TenSanPham=Áo sơ mi' \
  -F 'MoTa=Áo sơ mi tay dài' \
  -F 'images=@/path/to/front.jpg' -F 'images=@/path/to/back.jpg'
```

Trên PowerShell dùng `curl.exe`, thay cổng 6969 bằng 8082 theo `.env` hiện tại. Xem thêm `requests.http` hoặc import `postman/Clothes-MVC-API.postman_collection.json`; chọn file thật cho các trường multipart trước khi gửi.

```http
GET /api/admin/products/1/images?selectable=true

POST /api/admin/products/1/variants
Content-Type: application/json

{ "MaMau": 1, "MaKichCo": 2, "MaAnhSanPham": 10, "SKU": "AO001-DEN-M", "GiaBan": "350000" }

PATCH /api/admin/products/1/variants/3/image
Content-Type: application/json

{ "MaAnhSanPham": 11, "PhienBan": 0 }
```

Các ca lỗi để thử trên database test:

| Request | Kỳ vọng |
| --- | --- |
| POST multipart /products có thông tin nhưng không có images | 422 IMAGE_REQUIRED, không tạo sản phẩm |
| POST /products/1/variants với MaAnhSanPham thuộc sản phẩm 2 | 422 INVALID_VARIANT_IMAGE |
| POST /products/1/variants với SKU đã tồn tại | 409 DUPLICATE_SKU |
| PATCH /products/1/variants/3 với `{ "GiaBan": "100", "PhienBan": 0 }` khi bản hiện tại là 1 | 409 STALE_VERSION |
| DELETE /colors/1 khi biến thể đang dùng màu | 409 COLOR_IN_USE hoặc RESOURCE_IN_USE nếu cạnh tranh |
| PATCH /products/1/variants/3 với `{ "SoLuongTon": 10, "PhienBan": 0 }` | 400 UNKNOWN_FIELD |
| DELETE /products/1/images/10 khi là ảnh đang dùng cuối | 409 LAST_ACTIVE_IMAGE |

## Kiểm thử và giới hạn xác minh

```powershell
npm test
npm run test:integration
```

- `npm test`: 32 test đã đạt (validation, service với DB mock, HTTP parser, giải mã upload thật, transaction/file compensation với lỗi giả lập, startup). Không ghi database thật.
- `npm run test:integration` mặc định chỉ đọc DB đang cấu hình, ngoài các request lỗi được chặn trước khi ghi. Lần chạy 14/11/2026: 5 mục đạt, 1 mục CRUD ghi bị skip có chủ ý. Đọc đủ sáu bảng, health/danh sách/cây/phân trang hoạt động, row count trước/sau không đổi.
- Không có DB test riêng với sáu bảng hiện tại trong môi trường; vì vậy **chưa chạy CRUD ghi hoặc các request cạnh tranh trên MySQL thật**. Mock không chứng minh hành vi khóa/FK/rollback của DB thật. Chưa chạy Postman Collection Runner với API mới; báo cáo Postman cũ không áp dụng phiên bản này.
- Đã có suite CRUD tùy chọn, bao gồm ảnh+biến thể, trùng mã, phiên bản cạnh tranh, thay ảnh cần xác nhận, cây danh mục, sắp cỡ atomic, rollback file lỗi, phân trang nhiều ảnh/biến thể, chọn/ngừng ảnh đồng thời và xóa hai ảnh cuối đồng thời.

Chạy suite ghi chỉ khi một database test khác đã được chuẩn bị schema bên ngoài:

```powershell
$env:TEST_DB_NAME = 'clothes_mvc_test' # schema phải tồn tại sẵn và khác DB_NAME
$env:TEST_DB_WRITE = 'true'
npm run test:integration
Remove-Item Env:TEST_DB_WRITE
Remove-Item Env:TEST_DB_NAME
```

Suite không tự tạo/sửa schema; chỉ tạo dữ liệu test qua API và dọn đúng các ID do nó tạo. Không dùng `clothes_mvc` thật làm database test. Các ca chưa kiểm chứng đầy đủ cần chạy thêm trên môi trường test: FK từ bảng ngoài, tồn kho khác 0 do module nhập kho tạo, ảnh null từ dữ liệu cũ, lỗi disk/DB giữa chừng thực tế, mất kết nối đúng lúc COMMIT và hai lần chuyển cha đồng thời.

Đối chiếu AC01–AC28: AC01/AC02 và phần đọc/validation đã chạy với DB thật; nghiệp vụ của các AC khác được kiểm tra bằng test/mock ở mức phù hợp. Chưa coi toàn bộ 28 tiêu chí tích hợp ghi là đã nghiệm thu.
