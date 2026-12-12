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
