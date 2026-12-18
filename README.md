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

### Đăng nhập Google và bàn giao

1. Giữ `AUTH_MODE=demo` (mặc định) trong lúc thử nghiệm. Mọi vai trò có thể đăng nhập bằng username và mật khẩu. Giảng viên cũng có thể dùng email hiện tại.
2. Tạo OAuth Client ID loại Web application trong Google Cloud. Thêm từng địa chỉ gốc của giao diện vào Authorized JavaScript origins, gồm giao thức, tên miền và cổng nếu có. Đặt `GOOGLE_CLIENT_ID` trên server và khởi động lại để hiện nút Google. Không cần client secret.
3. Trong **Tài khoản**, Đào tạo nhập email @fpt.edu.vn và tích **Cho phép đăng nhập Google** cho tài khoản quản trị trước. Thử đăng nhập Google trong cửa sổ riêng trước khi chuyển chế độ. Tài khoản cũ và tài khoản mẫu không mặc nhiên được cấp quyền.
4. Chỉ Đào tạo được thêm email có sẵn và cấp quyền Google. Thêm cán bộ đào tạo, trưởng bộ môn tại **Tài khoản** và giảng viên tại **Danh mục → Giảng viên**. Giảng viên vẫn cần lớp hoặc sự kiện trong học kỳ hiện tại.
5. Khi bàn giao, đặt `AUTH_MODE=google`, giữ `GOOGLE_CLIENT_ID`, chạy production qua HTTPS và khởi động lại. Chế độ này chặn đăng nhập và phiên cũ bằng mật khẩu. Tài khoản mới được cấp Google ngay khi tạo. Chỉ tài khoản Google Workspace có email đã xác minh và miền tổ chức fpt.edu.vn được chấp nhận. Tên giảng viên trong Excel vẫn đối chiếu theo email hoặc tiền tố, kể cả hồ sơ @fe.edu.vn.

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

- Kiểm tra các phân công cũ. Mỗi giảng viên và mỗi trưởng bộ môn chỉ được gắn với một bộ môn. Nếu tồn tại phân công trùng, xử lý trước khi tạo chỉ mục duy nhất.
- Lần đầu khởi động, hệ thống đối chiếu tên đăng nhập để liên kết hồ sơ giảng viên cũ chưa có liên kết. Kiểm tra các hồ sơ còn thiếu trong trang Tài khoản. Liên kết đã lưu dùng ID.
- API tự tạo Bộ môn Cơ bản (mã CB) khi khởi động hoặc dùng lại đơn vị có tên Cơ bản hoặc Bộ môn Cơ bản. Phân công trưởng bộ môn và giảng viên tại mục Bộ môn. Chỉ các môn được đánh dấu dùng chung chuyển về đơn vị này. Môn liên kết nhiều chuyên ngành vẫn có thể do bộ môn khác phụ trách.
- Trong Học kỳ, nhập ngày đầu và cuối kỳ, ngày kết thúc Block 1 và ngày bắt đầu Block 2. Block 1 bắt đầu cùng ngày với học kỳ, Block 2 kết thúc cùng ngày với học kỳ. Có thể nghỉ giữa hai Block nhưng không được trùng ngày. Chọn Sửa để bổ sung ngày cho các kỳ cũ. Hệ thống ưu tiên học kỳ và Block theo ngày tại Việt Nam. Giữa hai học kỳ, hệ thống dùng kỳ vừa kết thúc gần nhất cho bộ lọc.
- Khi khởi động, API bổ sung các kỳ có lớp môn nhưng thiếu trong danh mục. Kỳ chưa thiết lập ngày vẫn xem được báo cáo. Trước khi thêm lớp hoặc import vào kỳ đó, vào Học kỳ → Sửa để khai báo lịch. Seeder giữ nguyên lịch đã nhập.
- Mở hồ sơ bằng mã sinh viên để chuyển lớp. Chọn chuyên ngành mới hoặc chuyển sang mã lớp cùng môn, cùng kỳ và cùng Block. Lịch sử chỉ ghi nhận các lần chuyển thực hiện qua chức năng này từ khi cập nhật.
- Kiểm tra kết nối bằng `npm --prefix server run seed:fresh -- --check`. Xem trước dữ liệu mẫu bằng `npm --prefix server run seed:fresh`. Tùy chọn `--reset-data` chỉ dành cho môi trường thử nghiệm vì thay thế dữ liệu nghiệp vụ.

## 7. Điểm danh

- Khi tạo môn, nhập số buổi và số buổi vắng tối đa. Mỗi sinh viên được điểm danh bù một lần cho mỗi lần học môn.
- Nhập tệp mã lớp trước khi nhập điểm danh. Với môn mới, thêm cột Số buổi và Vắng tối đa hoặc tạo môn trước. Với sinh viên mới, ghi rõ chuyên ngành và khóa.
- Khi đang học, sinh viên vắng hai buổi liên tiếp gần nhất hoặc chạm giới hạn vắng sẽ được đưa vào danh sách có nguy cơ. Vượt giới hạn sẽ chuyển sang Đã trượt điểm danh.
- Mở hồ sơ sinh viên để xem lịch sử theo môn. Khôi phục điểm danh chuyển Vắng thành Có mặt. Chỉ giảng viên trực tiếp dạy lớp được xác nhận bù sau khi xem lý do vắng.

### Ghi đè và hoàn tác import

- Khi xác nhận, hệ thống ghi đè các dòng hợp lệ đã có, kể cả khi giá trị trùng hoặc ngày chốt cũ hơn. Nếu có dòng lỗi, toàn bộ tệp không được ghi. Dòng không có trong tệp vẫn được giữ.
- Ô tùy chọn để trống xóa giá trị cũ. Thiếu cả cột thì giữ dữ liệu cũ. Giảng viên từng buổi theo tệp điểm danh, không thay đổi phân công lớp môn.
- Kết quả trong tệp thay thế trạng thái đã điều chỉnh hoặc đã bù. Nhật ký điều chỉnh vẫn còn. Tạo lượt bù mới vẫn cần giảng viên xác nhận.
- Vào **Import dữ liệu → Lịch sử import**. Chỉ Đào tạo có thể chọn **Hoàn tác**. Nếu nhiều lần nhập cùng tác động đến một bản ghi, hoàn tác lần mới nhất trước. Hệ thống chặn hoàn tác khi bản ghi đã bị sửa sau import hoặc khi việc khôi phục vi phạm liên kết dữ liệu. Lịch sử vẫn lưu người và thời điểm hoàn tác.

### Sinh viên quay lại học

- Nếu mã sinh viên không đổi, nhập điểm danh với mã đó. Chỉ những buổi có bản ghi trong tệp được tính. Hệ thống không tự ghi vắng cho các buổi trước khi sinh viên tham gia.
- Nếu mã thay đổi, tạo hoặc nhập hồ sơ mã mới. Đào tạo hoặc Cán bộ đào tạo mở hồ sơ mới, nhập mã cũ, đối chiếu họ tên và khóa rồi chọn **Liên kết mã cũ**.
- Lịch sử điểm danh theo môn hiển thị mã gốc của từng lớp cho hai vai trò trên. Có thể gỡ liên kết ngay tại hồ sơ mới. Liên kết và gỡ liên kết đều giữ nguyên dữ liệu điểm danh từng lớp.

## 8. Quản lý sự kiện

- Trưởng bộ môn giao sự kiện theo học kỳ cho một giảng viên trong bộ môn. Giảng viên chỉ phụ trách sự kiện vẫn có thể đăng nhập trong kỳ đó.
- Mỗi lần gửi kế hoạch, giảng viên chọn tệp ZIP hoặc liên kết Google Drive. Trưởng bộ môn duyệt hoặc trả lại kèm lý do. Thông báo hiển thị trong hộp thư của người nhận.
- Mỗi tài khoản có danh sách sự kiện đã đánh dấu riêng.
