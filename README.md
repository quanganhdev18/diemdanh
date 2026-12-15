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
- Trong Học kỳ, nhập ngày đầu và cuối kỳ, ngày kết thúc Block 1 và ngày bắt đầu Block 2. Block 1 bắt đầu cùng ngày với học kỳ, Block 2 kết thúc cùng ngày với học kỳ. Có thể nghỉ giữa hai Block nhưng không được trùng ngày. Chọn Sửa để bổ sung ngày cho các kỳ cũ. Hệ thống ưu tiên học kỳ và Block theo ngày tại Việt Nam. Giữa hai học kỳ, hệ thống dùng kỳ vừa kết thúc gần nhất cho bộ lọc và tính bảo lưu. Khi chưa có lịch phù hợp, cách tính bảo lưu mặc định vẫn dùng ba kỳ mỗi năm.
- Khi khởi động, API bổ sung các kỳ có lớp môn nhưng thiếu trong danh mục. Kỳ chưa thiết lập ngày vẫn xem được báo cáo. Trước khi thêm lớp hoặc import vào kỳ đó, vào Học kỳ → Sửa để khai báo lịch. Seeder giữ nguyên lịch đã nhập.
- Mở hồ sơ bằng mã sinh viên để chuyển lớp. Chọn chuyên ngành và lớp đích. Lịch sử chỉ ghi nhận các lần chuyển thực hiện qua chức năng này từ khi cập nhật.
- Kiểm tra kết nối bằng `npm --prefix server run seed:fresh -- --check`. Xem trước dữ liệu mẫu bằng `npm --prefix server run seed:fresh`. Tùy chọn `--reset-data` chỉ dành cho môi trường thử nghiệm vì thay thế dữ liệu nghiệp vụ.

## 7. Quy định điểm danh

- Khi tạo môn, nhập **Số buổi**, **Vắng tối đa** và **Bù tối đa**. Hai giới hạn có thể bằng 0 và không vượt tổng số buổi. Môn cũ 9 buổi giữ mức 1 vắng, 1 bù. Môn cũ 18 buổi giữ mức 3 vắng, 2 bù.
- Khi nhập tệp lớp môn có mã mới, thêm ba cột trên hoặc tạo môn trước. Với mã đã có, mẫu cũ vẫn dùng được. Đổi quy định trong danh mục Môn để xác nhận áp dụng cho lớp đang học. Lớp đã hoàn thành giữ quy định cũ.
- Khi đang học, vắng hai buổi gần nhất liên tiếp hoặc chạm giới hạn vắng sẽ có cảnh báo cấm thi. Vượt giới hạn thì bị cấm thi. Chỉ cảnh báo bỏ học khi bị cấm thi do vắng ở ít nhất hai môn khác nhau trong cùng kỳ, kể cả khác Block.
- Bộ lọc Ngành và Chuyên ngành dựa trên lớp sinh viên hiện tại. Môn do ngành khác phụ trách vẫn xuất hiện nếu có liên kết với chuyên ngành đã chọn và có lớp trong kỳ.

## 8. Bảo lưu và lịch sử mã sinh viên

- Trong hồ sơ sinh viên, nhập học kỳ đầu tiên nếu còn thiếu. Dùng kỳ hiện tại của hệ thống để tính số kỳ đã kết thúc, kể cả khi bảo lưu nhiều lần. Thay đổi bộ lọc trên đầu trang không làm thay đổi mốc này.
- Sau 9 kỳ, sinh viên từng bảo lưu và còn nợ môn cần được cấp mã để học tiếp. Sau 11 kỳ, nếu chưa hoàn thành, cấp mã học lại từ đầu. Kỳ cấp mã học lại là kỳ đầu của chu kỳ mới. Kết quả trước đó vẫn xem được trong lịch sử.
- Hệ thống đối chiếu các môn đã ghi danh ở kỳ trước với các môn đã đạt. Hãy kiểm tra dữ liệu còn thiếu trước khi xác nhận. Ba kỳ liên tiếp đã kết thúc mà không có lần có mặt hoặc học bù sẽ phát cảnh báo thôi học, kể cả khi đang bảo lưu. Hệ thống không tự chuyển sang thôi học.
- Super Admin và Quản lý đào tạo mở Thông báo, chọn mã sinh viên để kiểm tra và nhập mã mới. Có thể tra cứu mã cũ ở danh sách sinh viên. Tệp dùng mã cũ sẽ bị chặn để tránh tạo trùng hồ sơ. Mã đăng nhập được giữ nguyên.
