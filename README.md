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
| `truongbomon` | Trưởng bộ môn | Xem và xuất dữ liệu học vụ thuộc bộ môn được giao, xem và cập nhật ảnh sự kiện được giao trực tiếp |

**Phân công sau khi tạo tài khoản**

1. Đăng nhập bằng Super admin, mở **Bộ môn → Thêm bộ môn**. Nhập tên thật, chọn các chuyên ngành và chọn tài khoản Trưởng bộ môn. Dùng **Phân công** để cập nhật.
2. Super admin hoặc Quản lý đào tạo mở **Sự kiện → Thêm sự kiện**, nhập tên và chọn người phụ trách. Có thể giao lại bằng **Phân công**.
3. Trưởng bộ môn mở **Sự kiện**, chọn ảnh JPEG hoặc PNG (tối đa 5 MB) và bấm **Cập nhật ảnh**. Khi chưa có phân công, danh sách tương ứng sẽ trống.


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

Super admin và Quản lý đào tạo xem được bộ mẫu. Nếu cần cho Trưởng bộ môn xem, Super admin vào **Bộ môn → Phân công** rồi gán chuyên ngành mẫu cho bộ môn tương ứng.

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
