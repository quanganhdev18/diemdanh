# Hướng dẫn cài đặt và vận hành

Các lệnh dưới đây chạy từ thư mục gốc của kho mã nguồn, trừ khi có chỉ dẫn khác.

## 1. Chuẩn bị môi trường

- Node.js 24 và npm.
- MongoDB Atlas hoặc MongoDB chạy dưới dạng replica set để hỗ trợ giao dịch.

Cài các gói theo phiên bản trong tệp khóa của từng thư mục.

```sh
npm --prefix server ci
npm --prefix client ci
```

## 2. Cấu hình

Tạo tệp `server/.env` trên máy phát triển. Nếu đã có tệp này, giữ lại cấu hình đang sử dụng.

| Biến môi trường | Cách thiết lập |
| --- | --- |
| `MONGODB_URI` | Chuỗi kết nối MongoDB có tên cơ sở dữ liệu |
| `JWT_SECRET` | Khóa ngẫu nhiên riêng cho từng môi trường |
| `PORT` | Tùy chọn, mặc định là `3000` |

Không đưa tệp `.env`, thông tin đăng nhập hoặc chuỗi kết nối vào Git, tài liệu hay nhật ký.

### Khởi tạo lần đầu

Nếu cơ sở dữ liệu chưa có tài khoản quản trị, thêm tạm `ADMIN_USERNAME` và `ADMIN_PASSWORD` vào `server/.env`, sau đó chạy lệnh sau.

```sh
node --env-file=server/.env server/scripts/create-admin.js
```

Lệnh này giữ nguyên tài khoản quản trị đã có. Sau khi khởi tạo thành công, xóa hai biến tạm khỏi tệp cấu hình.

## 3. Chạy trên máy phát triển

Mở hai cửa sổ terminal tại thư mục gốc và chạy mỗi lệnh trong một cửa sổ riêng.

| Thành phần | Lệnh |
| --- | --- |
| API | `npm --prefix server run dev` |
| Giao diện | `npm --prefix client run dev` |

Mở địa chỉ do Vite hiển thị. Với cấu hình mặc định, truy cập [API kiểm tra trạng thái](http://localhost:3000/api/health) để xác nhận máy chủ trả về `{"ok":true}`.

Nếu đổi cổng API, cập nhật địa chỉ proxy trong `client/vite.config.js` cho khớp.

## 4. Kiểm thử và đóng gói

```sh
npm --prefix server test
node --test --test-concurrency=1 "client/*.test.js"
npm --prefix client run lint
npm --prefix client run build
```

Bản dựng giao diện nằm trong `client/dist`.

## 5. Triển khai

Trên Render, tạo Blueprint từ `render.yaml` tại thư mục gốc. Cung cấp `MONGODB_URI` trong cấu hình môi trường của dịch vụ. Blueprint tự tạo `JWT_SECRET`.

Nếu dùng Atlas, thêm các dải IP kết nối ra của dịch vụ vào danh sách cho phép của cụm MongoDB. Sau khi triển khai, kiểm tra đường dẫn `/api/health` và mở trang gốc để xác nhận giao diện tải được.

## 6. Cập nhật trên cơ sở dữ liệu đã có

Sao lưu trước khi nâng cấp. Khởi động lại API sau khi cập nhật. Không chạy lệnh đặt lại dữ liệu để áp dụng phiên bản mới.

- Kiểm tra các phân công cũ. Mỗi giảng viên và mỗi trưởng bộ môn chỉ được gắn với một ngành. Nếu tồn tại phân công trùng, xử lý trước khi tạo chỉ mục duy nhất.
- Lần đầu khởi động, hệ thống đối chiếu tên đăng nhập để liên kết hồ sơ giảng viên cũ chưa có liên kết. Kiểm tra các hồ sơ còn thiếu trong trang Tài khoản. Liên kết đã lưu dùng ID.
- API tự tạo Bộ môn Cơ bản (mã CB) khi khởi động hoặc dùng lại đơn vị có tên Cơ bản hoặc Bộ môn Cơ bản. Phân công trưởng bộ môn và giảng viên tại mục Ngành. Chỉ các môn được đánh dấu dùng chung chuyển về đơn vị này. Môn liên kết nhiều chuyên ngành vẫn có thể do ngành khác phụ trách.
- Trong Học kỳ, nhập ngày đầu và cuối kỳ, ngày kết thúc Block 1 và ngày bắt đầu Block 2. Block 1 bắt đầu cùng ngày với học kỳ, Block 2 kết thúc cùng ngày với học kỳ. Có thể nghỉ giữa hai Block nhưng không được trùng ngày. Chọn Sửa để bổ sung ngày cho các kỳ cũ. Hệ thống ưu tiên học kỳ và Block theo ngày tại Việt Nam. Giữa hai học kỳ, hệ thống dùng kỳ vừa kết thúc gần nhất cho bộ lọc.
- Khi khởi động, API bổ sung các kỳ có lớp môn nhưng thiếu trong danh mục. Kỳ chưa thiết lập ngày vẫn xem được báo cáo. Trước khi thêm lớp hoặc import vào kỳ đó, vào Học kỳ → Sửa để khai báo lịch. Seeder giữ nguyên lịch đã nhập.
- Mở hồ sơ bằng mã sinh viên để chuyển lớp. Chọn chuyên ngành mới hoặc chuyển sang mã lớp cùng môn, cùng kỳ và cùng Block. Lịch sử chỉ ghi nhận các lần chuyển thực hiện qua chức năng này từ khi cập nhật.
- Kiểm tra kết nối bằng `npm --prefix server run seed:fresh -- --check`. Xem trước dữ liệu mẫu bằng `npm --prefix server run seed:fresh`. Tùy chọn `--reset-data` chỉ dành cho môi trường thử nghiệm vì thay thế dữ liệu nghiệp vụ.

## 7. Điểm danh

- Khi tạo môn, nhập số buổi và số buổi vắng tối đa. Mỗi sinh viên được điểm danh bù một lần cho mỗi lần học môn.
- Nhập tệp mã lớp trước khi nhập điểm danh. Với môn mới, thêm cột Số buổi và Vắng tối đa hoặc tạo môn trước. Với sinh viên mới, ghi rõ chuyên ngành và khóa.
- Khi đang học, sinh viên vắng hai buổi liên tiếp gần nhất hoặc chạm giới hạn vắng sẽ được đưa vào danh sách có nguy cơ. Vượt giới hạn sẽ chuyển sang Đã trượt điểm danh.
- Mở hồ sơ sinh viên để xem lịch sử theo môn. Khôi phục điểm danh chuyển Vắng thành Có mặt. Chỉ giảng viên trực tiếp dạy lớp được xác nhận bù sau khi xem lý do vắng.

### Sinh viên quay lại học

- Nếu mã sinh viên không đổi, nhập điểm danh với mã đó. Chỉ những buổi có bản ghi trong tệp được tính. Hệ thống không tự ghi vắng cho các buổi trước khi sinh viên tham gia.
- Nếu mã thay đổi, tạo hoặc nhập hồ sơ mã mới. Đào tạo hoặc Cán bộ đào tạo mở hồ sơ mới, nhập mã cũ, đối chiếu họ tên và khóa rồi chọn **Liên kết mã cũ**.
- Lịch sử điểm danh theo môn hiển thị mã gốc của từng lớp cho hai vai trò trên. Có thể gỡ liên kết ngay tại hồ sơ mới. Liên kết và gỡ liên kết đều giữ nguyên dữ liệu điểm danh từng lớp.

## 8. Quản lý sự kiện

- Trưởng bộ môn giao sự kiện theo học kỳ cho một giảng viên trong ngành. Giảng viên chỉ phụ trách sự kiện vẫn có thể đăng nhập trong kỳ đó.
- Mỗi lần gửi kế hoạch, giảng viên chọn tệp ZIP hoặc liên kết Google Drive. Trưởng bộ môn duyệt hoặc trả lại kèm lý do. Thông báo hiển thị trong hộp thư của người nhận.
- Mỗi tài khoản có danh sách sự kiện đã đánh dấu riêng.
