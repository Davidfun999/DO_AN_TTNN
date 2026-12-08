# CLOTHES · Quản lý cửa hàng

Frontend React + Bootstrap cho sáu nhóm quản lý sản phẩm. Đã cập nhật theo backend `/api/admin` trong `../clothes-mvc-api`, giữ giao diện xanh hiện có.

## Chạy local

Bật MySQL/XAMPP và chạy backend trước:

```powershell
cd E:\STUDY\web_clothes_backend\clothes-mvc-api
npm start
```

Trong terminal khác:

```powershell
cd E:\STUDY\web_clothes_backend\frontend
npm ci
npm run dev
```

Mở URL Vite in ra, mặc định **http://127.0.0.1:5173**. Dev server chuyển tiếp cả `/api` và `/uploads` tới `http://127.0.0.1:8082`. Nếu backend dùng cổng khác, đặt `VITE_BACKEND_URL` trong `.env` rồi khởi động lại Vite. Không đưa thông tin đăng nhập DB vào frontend.

Vite 7 đang dùng yêu cầu Node 20.19+ hoặc 22.12+. Máy hiện tại có Node 20.14.0: build/dev server và các test đã chạy thành công nhưng Vite có cảnh báo phiên bản; nên dùng Node thuộc dải được Vite hỗ trợ. Không thay phiên bản Node toàn máy trong lần sửa này.

```powershell
npm test
npm run build
npm run preview
```

`preview` cũng chuyển tiếp `/api` và `/uploads`. Khi deploy `dist`, web server cần proxy hai tiền tố này tới backend. Giao diện không có đăng nhập/phân quyền; backend hiện cũng chưa bảo vệ API quản trị.

## Luồng quản lý

1. Tạo danh mục, màu và kích cỡ.
2. Thêm sản phẩm: chọn danh mục, nhập mã/tên và chọn **1–10 ảnh** JPG/PNG/WebP, mỗi ảnh tối đa **5 MiB**. Thông tin và tất cả ảnh gửi trong **một request multipart**; không tạo sản phẩm rỗng ảnh rồi upload riêng.
3. Mở **Biến thể**, chọn **Danh mục sản phẩm** trước rồi chọn sản phẩm thuộc danh mục đó. Đổi danh mục sẽ bỏ lựa chọn sản phẩm và danh sách biến thể cũ. Khi mở từ nút biến thể của một sản phẩm, danh mục tương ứng được chọn sẵn. Danh sách chỉ gồm sản phẩm được gán trực tiếp vào danh mục đã chọn. Khi thêm biến thể, chọn màu/cỡ và **ảnh đang sử dụng của sản phẩm đó**. Có thể chọn ảnh có sẵn hoặc bấm **Tải ảnh mới → chọn file → Tải ảnh lên và chọn** ngay trong form; ảnh mới được tự chọn, các thông tin đã nhập vẫn giữ nguyên. Tồn kho khởi tạo bằng 0 và chỉ xem; giá gửi chuỗi số để không mất chính xác 18 chữ số.
4. Mở **Ảnh sản phẩm**, chọn **Danh mục sản phẩm** trước rồi chọn sản phẩm thuộc danh mục đó để thêm nhiều ảnh, thay file hoặc đổi trạng thái. Đổi danh mục sẽ bỏ lựa chọn sản phẩm và danh sách ảnh cũ. Khi mở từ một sản phẩm, danh mục tương ứng được chọn sẵn. Ảnh không có màu và không cho nhập đường dẫn tự do. Thứ tự do backend gán.

Trong bảng sản phẩm hoặc cửa sổ chi tiết có nút đi thẳng tới ảnh/biến thể của đúng sản phẩm. Hai màn hình này yêu cầu chọn sản phẩm, không gọi API danh sách con toàn cục.

Bộ chọn danh mục ở cả hai màn hình tách theo từng cấp: lúc đầu chỉ hiện danh mục gốc (ví dụ **Áo**); chọn Áo mới xuất hiện ô danh mục con (ví dụ **Áo Thun**). Hỗ trợ nhiều cấp. Đổi một cấp cha sẽ bỏ các cấp con và sản phẩm đã chọn. Khi mở từ sản phẩm có sẵn, toàn bộ đường dẫn danh mục được chọn lại tương ứng.

Tải ảnh trong form biến thể (cả thêm mới và đổi ảnh) dùng API ảnh `/products/:productId/images`, nhận mã ảnh mới rồi mới dùng mã đó khi lưu biến thể bằng JSON. Không đổi schema hay hợp đồng API biến thể. Upload là thao tác lưu riêng: ảnh đã tải vẫn thuộc thư viện sản phẩm nếu hủy form hoặc lưu biến thể bị lỗi. Trong lúc upload, form bị khóa; nếu upload lỗi, dữ liệu nhập và file đã chọn được giữ để thử lại. Cần tải xong hoặc bỏ file đang chọn trước khi lưu biến thể để tránh vô tình dùng ảnh cũ.

## Các thao tác

- Danh mục: sửa tên/cha; nút **Ẩn / hiện** riêng; xem cây; nhấn tên để lọc sản phẩm; không cho chọn chính mình hoặc hậu duệ làm cha.
- Kích cỡ: sửa tên/thứ tự; **Sắp xếp** lưu thứ tự nhiều kích cỡ cùng lúc, tối đa 1000 dòng.
- Màu: sửa tên/HEX, cho phép HEX trống.
- Sản phẩm: sửa thông tin riêng với **Trạng thái bán**; chi tiết đọc `Anhs`, `BienThes`, `DanhMuc`; ảnh đại diện đọc `AnhDaiDien`.
- Biến thể: sửa SKU/màu/cỡ/giá; **Đổi ảnh**, **Trạng thái bán**, **Ngưỡng tồn** có form và endpoint riêng. Mỗi lần sửa/xóa dùng `PhienBan` từ bản ghi hiện tại. Bản ghi cũ thiếu ảnh cần đổi ảnh trước khi sửa trường khác.
- Thay file ảnh đang có biến thể dùng: hiển thị số biến thể và ô xác nhận. Chỉ gửi `XacNhanAnhHuong=true` khi người dùng chọn xác nhận. Nếu số tham chiếu thay đổi, phản hồi backend vẫn yêu cầu xác nhận lại khi cần.
- Xóa luôn có hộp xác nhận, hiển thị lỗi liên kết/tồn kho/ảnh cuối từ backend. Không tự xóa các dữ liệu liên quan để vượt ràng buộc.

## Hợp đồng API và lỗi

`src/api.js` dùng `/api/admin`, đọc `meta` để phân trang, query `q` để tìm kiếm. Lookup tải đầy đủ các trang, không dừng ở 100 dòng đầu. `FormData` không đặt Content-Type thủ công để trình duyệt tự tạo boundary.

Lỗi giữ nguyên `errMessage`, `errorKey`, `errors`, `details`. Form hiển thị lỗi trường và giữ dữ liệu nhập. Với `STALE_VERSION`, có nút **Tải lại bản mới**; thao tác này thay dữ liệu trong form bằng bản mới nhất, không tự gửi lại yêu cầu cũ. Xóa với phiên bản cũ bị khóa đến khi đóng và tải lại.

Các trường ID tự sinh, chủ sở hữu sản phẩm của ảnh/biến thể, tồn kho, ngày, đường dẫn ảnh và cờ thử đồ không được đưa vào payload sửa. Danh mục, trạng thái và phiên bản dùng đúng endpoint riêng để tránh lưu nhiều request từng phần.

## Kiểm tra đã chạy

- 14 test logic danh mục và hợp đồng API/payload: chọn danh mục theo từng cấp, whitelist, nullable, ảnh bắt buộc, multipart nhiều file, upload ảnh ngay trong form biến thể đúng sản phẩm, ảnh có sẵn, số tiền lớn, scope sản phẩm, phân trang `meta`, tìm kiếm `q`, phiên bản và lỗi xác nhận.
- 5 ca render component React và test bao ngoài: form tạo sản phẩm, form biến thể, xác nhận thay ảnh, thiếu ảnh, sáu mục quản lý. Đây là server-side render test, không chạy effects hay tương tác trình duyệt.
- Build production thành công.
- HTTP local và proxy tới backend được kiểm tra bằng các request chỉ đọc; không thêm/sửa/xóa dữ liệu thật để kiểm thử frontend.
- **Chưa kiểm tra trực quan hoặc end-to-end bằng trình duyệt**: Computer Use tự dừng vì không xác định được URL trên Windows đủ tin cậy để thực thi chính sách. Không coi test render là thay thế kiểm thử tương tác trình duyệt.

Các ca cần chạy trên môi trường DB test riêng: tạo sản phẩm có nhiều ảnh; thêm biến thể và đổi ảnh; thay ảnh cần xác nhận; xung đột phiên bản; xóa bị FK/ảnh cuối chặn; responsive và thao tác bàn phím thực tế. Có thể dùng backend suite tùy chọn theo README backend; không tự tạo schema test hoặc seed trên DB đang dùng.
