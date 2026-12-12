# Cảnh báo điểm danh — FPT Polytechnic Thanh Hóa

## Tạo ba tài khoản cố định

Từ thư mục dự án, chạy trong PowerShell:

```powershell
npm --prefix server run create-accounts
```

Lệnh dùng kết nối MongoDB trong `server/.env`. Khi tạo mới, terminal hiển thị tên đăng nhập và mật khẩu tạm của từng tài khoản một lần. Hãy lưu mật khẩu trước khi đóng terminal. Chạy lại lệnh sẽ giữ mật khẩu và phân công hiện có. Nếu tên đăng nhập đã thuộc vai trò khác, giao dịch dừng để quản trị viên kiểm tra.

| Tên đăng nhập | Vai trò | Phạm vi |
|---|---|---|
| `superadmin` | Super admin | Quản trị hệ thống, tạo bộ môn, gán chuyên ngành và người phụ trách |
| `quanlydaotao` | Quản lý đào tạo | Dữ liệu học vụ toàn trường, import và giao sự kiện |
| `truongbomon` | Trưởng bộ môn | Chỉ xem sự kiện được giao trực tiếp và quản lý thư mục, ảnh trong các sự kiện đó |

**Phân công sau khi tạo tài khoản**

1. Đăng nhập bằng Super admin, mở **Bộ môn → Thêm bộ môn**. Nhập tên thật, chọn các chuyên ngành và chọn tài khoản Trưởng bộ môn. Dùng **Phân công** để cập nhật.
2. Super Admin hoặc Quản lý đào tạo mở **Sự kiện → Thêm sự kiện**, nhập tên và chọn người phụ trách. Có thể giao lại bằng **Phân công**.
3. Trưởng bộ môn mở **Sự kiện được giao**. Khi chưa có phân công, danh sách sẽ trống. Danh sách gồm mọi sự kiện được giao cho tài khoản đang đăng nhập, kể cả sự kiện cũ. Khi chuyển người phụ trách, người cũ mất quyền xem và cập nhật ảnh. Danh sách tự tải lại khi quay lại cửa sổ hoặc mỗi 30 giây khi trang đang mở. Bấm **Làm mới** để kiểm tra ngay.

### Thư viện ảnh sự kiện

Cả ba vai trò có thể quản lý ảnh trong phạm vi sự kiện được phép truy cập. Các thay đổi được chia sẻ giữa những người có quyền với sự kiện.

1. Mở **Thư viện ảnh → ＋ Thư mục** để tạo thư mục. Chọn thư mục rồi bấm **Tải ảnh lên**. Mỗi lần tối đa 10 ảnh PNG hoặc JPEG, mỗi ảnh tối đa 5 MB. Có thể chọn **Chưa phân loại**.
2. Bấm ảnh để xem lớn, **Sửa** để đổi tên hoặc chuyển thư mục, **Thay ảnh** để thay nội dung và giữ tên. Ảnh cũ trước bản nâng cấp được giữ làm ảnh bìa.
3. Chọn thư mục để đổi tên hoặc xóa. Xóa thư mục sẽ xóa vĩnh viễn tất cả ảnh bên trong sau khi xác nhận. Có thể chuyển ảnh cần giữ sang thư mục khác trước khi xóa.
4. Máy chủ cần MongoDB Atlas hoặc replica set để lưu các thay đổi thư viện trong giao dịch.


## Tài khoản đăng nhập của tôi là gì?

Nếu bạn đã tạo Super admin khi kiểm thử, mở MongoDB Atlas → **Browse Collections** → chọn database của ứng dụng → **users**. Nhập bộ lọc bên dưới rồi xem trường `username` của tài khoản. Đây là tên dùng để đăng nhập trên giao diện.

```json
{ "role": "super_admin" }
```

Dùng mật khẩu hiện tại của tài khoản. Nếu đã đổi mật khẩu lần đầu, dùng mật khẩu mới. MongoDB chỉ lưu bản băm trong `passwordHash`. Nếu quên mật khẩu, xem mục cuối tài liệu.

## Tạo Super admin lần đầu

1. Cài Node.js 24. Mở PowerShell tại thư mục dự án và cài các gói nếu đây là lần đầu chạy trên máy.

   ```powershell
   Set-Location 'C:\Dự Án\diemdanh'
   npm --prefix server ci
   npm --prefix client ci
   ```

2. Mở `server\.env` trên máy bạn. Giữ cấu hình đang hoạt động và bổ sung các biến còn thiếu. Thay phần trong dấu `< >` bằng giá trị của bạn.

   ```dotenv
   MONGODB_URI=<chuỗi kết nối Atlas có tên database>
   JWT_SECRET=<khóa ngẫu nhiên riêng của backend>
   ADMIN_USERNAME=<tên đăng nhập bạn chọn>
   ADMIN_PASSWORD="<mật khẩu tạm bạn chọn>"
   ```

   Mật khẩu tạm cần ít nhất 8 ký tự, có chữ hoa, chữ thường, chữ số và tối đa 72 byte. Giữ tệp này riêng trên máy, ngoài Git.

3. Chạy script với Atlas hoặc MongoDB replica set.

   ```powershell
   Set-Location 'C:\Dự Án\diemdanh\server'
   node --env-file=.env scripts/create-admin.js
   ```

   Khi thấy **Đã tạo super admin đầu tiên**, dùng giá trị của `ADMIN_USERNAME` và `ADMIN_PASSWORD` để đăng nhập lần đầu. Nếu thấy **Super admin đã tồn tại**, dùng tài khoản đã có. Script chỉ tạo tài khoản đầu tiên. Việc sửa hai biến rồi chạy lại sẽ không đặt lại mật khẩu.

4. Sau khi tạo thành công và lưu thông tin đăng nhập ở nơi riêng tư, bạn có thể bỏ hai dòng `ADMIN_*`. Backend vẫn dùng `MONGODB_URI` và `JWT_SECRET`.

## Mở giao diện đăng nhập

Mở hai cửa sổ PowerShell tại `C:\Dự Án\diemdanh`.

| Cửa sổ | Lệnh |
|---|---|
| Backend | `npm --prefix server run dev` |
| Giao diện | `npm --prefix client run dev` |

Mở địa chỉ **Local** do Vite hiển thị, thường là `http://localhost:5173`. Nếu được yêu cầu đổi mật khẩu, nhập mật khẩu tạm vào ô **Mật khẩu hiện tại**, rồi nhập và xác nhận mật khẩu mới.

## Cấp tài khoản và đặt lại mật khẩu

- **Tạo tài khoản Phòng Đào tạo:** đăng nhập bằng Super admin → **Tài khoản** → **Thêm tài khoản** → chọn **Quản lý đào tạo** và nhập mật khẩu tạm.
- **Quên mật khẩu:** nhờ một Super admin còn đăng nhập được mở **Tài khoản**, chọn đúng người dùng và bấm **Đặt lại mật khẩu**. Nếu mất mật khẩu của Super admin duy nhất, ứng dụng hiện chưa có luồng tự khôi phục.
- **Bị giới hạn đăng nhập:** sau 5 lần nhập sai cho cùng tài khoản từ cùng IP, chờ 15 phút trước khi thử lại.

## Seed dữ liệu học vụ mẫu

Trong thư mục dự án, chạy `npm --prefix server run seed:demo`. Lệnh thêm dữ liệu vào database được cấu hình cho backend, trong một giao dịch. Chạy lại sẽ bỏ qua các bản ghi mẫu đã có. Nếu mã bị trùng với bản ghi khác, giao dịch sẽ bị hủy.

Mở **Tổng quan**, chọn **2026-2027 → Fall → Chuyên ngành mẫu 01**. Bộ mẫu có 7 sinh viên (PA99001–PA99007), 2 lớp môn (DEMO01.01 và DEMO02.01) và 8 lượt ghi danh. Số liệu dự kiến là 2 sinh viên nguy cơ trượt, 3 sinh viên trượt hoặc cấm thi và 2 sinh viên nguy cơ bỏ học. Các nhóm cảnh báo có thể trùng nhau.

Super admin và Quản lý đào tạo xem được bộ mẫu. Trưởng bộ môn không xem được dữ liệu học vụ, kể cả khi đã được phân công bộ môn.

## Triển khai React và Express trên Render

Express phục vụ giao diện từ `client/dist` và API tại `/api` trên cùng tên miền. Cấu hình nằm ở `render.yaml` trong thư mục gốc.

### 1. Đưa bản hiện tại lên GitHub

Tại thư mục dự án, kiểm tra các thay đổi và đưa đủ mã nguồn của cả hai phần lên nhánh `master`. Các lệnh sau chỉ chọn các đường dẫn liên quan đến bản triển khai.

```powershell
git add -- render.yaml README.md client/src client/index.html client/package.json client/package-lock.json server/app.js server/index.js server/config server/middleware server/models server/routes server/rules server/scripts server/services server/templates server/package.json server/package-lock.json server/.npmrc
git diff --cached --name-only
git commit -m "Cau hinh Render cho React va Express"
git push origin master
```

Kiểm tra danh sách trước khi commit, đặc biệt các file mới như `server/routes/assignments.js` và `client/src/pages/Assignments.jsx`. Giữ `server/.env` và mật khẩu ngoài Git.

### 2. Tạo dịch vụ

1. Mở [Render Dashboard](https://dashboard.render.com/), chọn **New → Blueprint** và kết nối kho GitHub.
2. Chọn nhánh `master`, đường dẫn `render.yaml`. Kiểm tra dịch vụ Node `diemdanh-app` và gói Free.
3. Nhập `MONGODB_URI` khi Render hỏi. Dùng chuỗi kết nối Atlas có đúng tên database đang dùng trên máy để truy cập tài khoản và dữ liệu hiện có. Blueprint tự sinh `JWT_SECRET` và đặt `NODE_ENV=production`, `NODE_VERSION=24`.
4. Xác nhận triển khai. Khi dịch vụ xuất hiện, mở **Connect → Outbound** và sao chép tất cả dải IP.
5. Mở [MongoDB Atlas](https://cloud.mongodb.com/), chọn đúng project → **Database & Network Access → IP Access List → Add IP Address**. Thêm lần lượt các dải CIDR vừa sao chép. Nếu lần khởi động đầu đã lỗi kết nối, chờ Atlas áp dụng xong rồi chọn **Manual Deploy → Deploy latest commit** trên Render.

### 3. Kiểm tra

Mở URL HTTPS Render cấp, thêm `/api/health` vào cuối đường dẫn. Kết quả mong đợi là `{"ok":true}`. Mở lại trang gốc, đăng nhập và thử tải lại trang `/warnings`. Nếu database mới chưa có tài khoản, chạy bước tạo tài khoản ở đầu tài liệu từ máy có quyền truy cập Atlas và trỏ đúng database.

Nếu dịch vụ đã được tạo thủ công bằng **Web Service**, vào **Settings**, để trống **Root Directory**, sao chép Build Command và Start Command từ `render.yaml`, đặt **Health Check Path** là `/api/health`. Trong **Environment**, đặt đủ bốn biến ở bước 2, tự tạo giá trị ngẫu nhiên riêng cho `JWT_SECRET`. Lưu rồi triển khai lại.

## Nhập dữ liệu theo ngày

Super admin và Quản lý đào tạo vào **Import dữ liệu**, chọn năm học, học kỳ rồi nhập lần lượt lớp môn, điểm danh và điểm. Hỗ trợ Excel, CSV hoặc Google Sheets.

- **Ngày dữ liệu** là ngày chốt của file, mặc định là hôm nay theo giờ Việt Nam. Khi nhập lại file cũ, chọn đúng ngày chốt cũ. **Ngày upload** là thời điểm máy chủ nhận lần xác nhận, được ghi tự động.
- **Bổ sung ô trống** giữ giá trị đã có, cho phép đổi Vắng thành Bù. **Ghi đè** cho phép thay đổi giá trị đã có khi ngày dữ liệu bằng hoặc mới hơn. File cũ vẫn có thể bổ sung buổi hoặc điểm còn thiếu. Ô tùy chọn trống không xóa dữ liệu.
- Mỗi trường được so sánh riêng. Khi file mới hơn xác nhận cùng giá trị, hệ thống cập nhật mốc ngày của trường đó. Dữ liệu có trước bản nâng cấp chưa có mốc ngày, nên xem kỹ trước khi chọn ghi đè.
- Bấm **Xem trước** để so sánh dữ liệu cũ, nội dung file và kết quả dự kiến. Nếu có dòng lỗi, sửa file rồi xem lại. Bấm **Xác nhận nhập** để lưu toàn bộ trong một giao dịch MongoDB (Atlas hoặc replica set).
- Mở **Lịch sử import** để lọc theo ngày upload, năm học, học kỳ hoặc loại dữ liệu. Chỉ Super admin được hoàn tác. Nếu bản ghi đã thay đổi hoặc hoàn tác làm mất liên kết, hệ thống từ chối cả lần hoàn tác.

### Tự kiểm tra trên dữ liệu mẫu

Dùng lớp môn thử nghiệm có lịch học bao gồm ngày 10 và 12 tháng 12 năm 2026. Với cùng sinh viên PA00001 và cùng lớp môn, nhập trạng thái 0 vào ngày 10/12, rồi nhập file ngày 12/12 cũng có trạng thái 0. Kiểm tra tổng vắng là 2. Nhập lại file thứ hai, tổng vẫn là 2. Đổi trạng thái ngày 12/12 thành 1 và chọn Ghi đè với cùng ngày dữ liệu, tổng còn 1. Hoàn tác lần sửa này để trở về 2.

Mỗi buổi được nhận diện theo sinh viên, lớp môn, ngày học và ca. Hai ca khác nhau trong cùng ngày là hai buổi. Trạng thái 0 là vắng, 1 là có mặt, 2 là bù.
