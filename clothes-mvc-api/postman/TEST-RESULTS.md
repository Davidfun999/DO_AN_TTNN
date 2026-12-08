# Kết quả kiểm thử bằng Postman (lịch sử phiên bản cũ)

> Báo cáo dưới đây chỉ áp dụng API cũ ngày 07/11/2026, không áp dụng `/api/admin` được cập nhật ngày 14/11/2026. Collection hiện tại đã đổi theo đặc tả mới và chưa chạy Collection Runner. Xem README để biết kết quả kiểm thử mới và các ca chưa chạy.

Ngày chạy: 07/11/2026. Chạy trực tiếp bằng Collection Runner trong Postman trên máy, chế độ Local, 1 lượt.

| Mục | Kết quả |
| --- | --- |
| Collection | Clothes MVC API - Local CRUD tests |
| API | http://127.0.0.1:8082/api |
| Số request | 55 |
| Kiểm tra đạt | 161/161 |
| Kiểm tra thất bại | 0 |
| Lỗi chạy request | 0 |
| Kiểm tra bỏ qua | 0 |
| Thời gian cả lượt | 8 giây 348 ms |
| Phản hồi trung bình | 8 ms |

## Nội dung đã kiểm tra

- Health và schema của 6 tài nguyên.
- Tạo, đọc chi tiết, đọc danh sách, cập nhật và xóa danh mục, màu sắc, kích cỡ, sản phẩm, biến thể, ảnh sản phẩm.
- Quan hệ dữ liệu, phân trang, tìm kiếm và lọc.
- Chuỗi tiếng Việt và giá tiền 18 chữ số.
- Tăng phiên bản biến thể sau khi sửa; từ chối sửa/xóa bằng phiên bản cũ.
- Từ chối JSON sai, thiếu trường bắt buộc, mã màu sai, sửa khóa chính, mã hàng trùng, khóa ngoại không tồn tại, tồn kho âm, danh mục làm cha của chính nó và giới hạn trang vượt mức.
- Từ chối xóa bản ghi còn được tham chiếu và trả 404 cho đường dẫn không tồn tại.

Các phản hồi 400, 404 và 409 trong tình huống dữ liệu sai là kết quả mong đợi, có assertion kiểm tra cụ thể.

## Dữ liệu sau kiểm thử

Collection tạo dữ liệu riêng với mã `PM_<thời gian>`, lưu ID từ phản hồi và xóa theo thứ tự quan hệ ở cuối lượt. Cả 6 bản ghi thử đã được xóa thành công; các request đọc lại đều nhận 404.

Đây là kiểm thử chức năng trên môi trường local, không phải kiểm thử tải hoặc đánh giá bảo mật toàn diện. Thời gian phản hồi chỉ phản ánh lượt chạy này.

## Cách chạy lại

1. Bật MySQL trong XAMPP và chạy `npm start` trong thư mục `clothes-mvc-api` nếu server chưa chạy.
2. Trong Postman, mở collection **Clothes MVC API - Local CRUD tests**. Nếu chưa có, Import file `Clothes-MVC-API.postman_collection.json` trong thư mục này.
3. Biến collection `baseUrl` mặc định là `http://127.0.0.1:8082/api`. Đổi biến này nếu bạn đổi cổng server.
4. Chọn **Run**, chế độ **Local**, **1 iteration**, giữ toàn bộ request theo đúng thứ tự rồi bắt đầu chạy.
5. Xem số **Passed**, **Failed** và **Errors**. Giữ các request cleanup cuối collection để xóa dữ liệu vừa tạo.

Các request phụ thuộc ID từ bước trước, nên hãy chạy cả collection. Nếu dừng giữa lượt hoặc request tạo dữ liệu bị lỗi, phần cleanup có thể chưa hoàn tất; kiểm tra dữ liệu có mã của lượt đó trước khi xóa thủ công.

File collection được tạo từ `scripts/build-postman-collection.js`. Khi sửa bộ kiểm thử, chạy `node scripts/build-postman-collection.js` từ thư mục project rồi nhập lại collection vào Postman.
