# App điểm danh và điểm số — Phòng Đào tạo FPT Polytechnic Thanh Hóa

## Cách làm việc
- Đọc toàn bộ `server/` trước khi sửa. Phần đã chạy thì giữ, không viết lại.
- Chỉ dùng JavaScript (ESM). Backend: Express, Mongoose. Frontend: React, Vite, Tailwind trong `client/`.
- Làm lần lượt từng giai đoạn. Cuối mỗi giai đoạn: chạy `npm test`, build client, commit, báo ngắn gọn đã làm gì và còn gì.
- Không đọc, in hay commit `server/.env`. Không dùng dữ liệu sinh viên thật.
- Gặp điểm chưa rõ về nghiệp vụ thì hỏi, không tự đặt quy tắc.
- Không tự thêm chức năng ngoài danh sách. Không bịa tên người, tên môn, tên ứng dụng.

## Hiện trạng
- Đã có: models, quy tắc (`server/rules/`), API danh mục, import, dashboard, cảnh báo, export.
- Đã chạy thật trên MongoDB Atlas: import CSV lớp môn và điểm danh, tải file export.
- Chưa kiểm chứng: đọc file `.xlsx`, nội dung file export, import điểm, Google Sheets, deploy Render.
- `server/middleware/demoGate.js` là mật khẩu tạm, bỏ khi xong giai đoạn 1.
- SheetJS cài từ cdn.sheetjs.com (0.20.3). Không thay bằng gói `xlsx` trên npm.

## Nghiệp vụ
- Phân cấp: Năm học > Học kỳ (Spring, Summer, Fall) > Chuyên ngành > Môn > Lớp môn > Sinh viên.
- `StudentGroup` (SD22301) là lớp sinh viên theo khóa. `CourseClass` (COM109.01) là lớp môn học. Hai thứ khác nhau.
- Mã sinh viên: PA + 5 chữ số.
- Môn 3 tuần = 9 buổi: vắng tối đa 1, bù tối đa 1. Môn 6 tuần = 18 buổi: vắng tối đa 3, bù tối đa 2.
- Điểm tổng kết = thành phần 40% + thi 60%. Vắng quá mức hoặc điểm thành phần < 5: cấm thi. Điểm thi < 5: trượt. Không thi lại.
- Nguy cơ bỏ học: đang học, nghỉ liên tiếp từ 2 buổi gần nhất và gần ngưỡng; hoặc trượt điểm danh từ 2 môn trong một học kỳ.
- Không nhập hay sửa tay điểm và điểm danh. Không có chức năng điểm danh, chấm điểm.
- Import: mặc định chỉ bổ sung ô trống (riêng Vắng được đổi thành Bù), có lựa chọn ghi đè. Còn dòng lỗi thì không ghi.
- Mọi trạng thái tính bằng `server/rules/`. Không tính lại ở frontend, không lưu vào database.

## Phân quyền (không có vai trò sinh viên)
| Quyền | Super admin | Quản lý đào tạo | Trưởng bộ môn |
|---|---|---|---|
| Xem, dashboard, export | Toàn trường | Toàn trường | Bộ môn được giao |
| Thêm/sửa/xóa danh mục, hồ sơ SV và import | Có | Có | Không |
| Tạo và giao sự kiện | Có | Có | Không |
| Xem và cập nhật ảnh sự kiện | Có | Có | Sự kiện được giao |
| Tài khoản, cài đặt, phân công bộ môn và chuyên ngành | Có | Không | Không |

Phải kiểm tra quyền ở API, không chỉ ẩn nút trên giao diện.

## Giai đoạn 1: Đăng nhập và phân quyền
- bcryptjs, JWT trong cookie httpOnly, SameSite=Strict, Secure khi production. Giới hạn số lần đăng nhập sai.
- Script tạo super admin đầu tiên, lấy tài khoản và mật khẩu từ biến môi trường.
- Super admin tạo, sửa, khóa, xóa, đặt lại mật khẩu; nhập mật khẩu tạm khi tạo hoặc đặt lại. Không có đăng ký.
- Đổi mật khẩu lần đầu, bật/tắt được trong cài đặt (`Setting.forcePasswordChange`).
- Khi xong: sai quyền trả 403, chưa đăng nhập trả 401, có kiểm thử API cho cả 3 vai trò.

## Giai đoạn 2: Giao diện
- Tham chiếu thiết kế Stitch trong `design/`. Chuyển thành component React, dùng dữ liệu từ API, không để dữ liệu mẫu viết cứng.
- Thiết kế Stitch đã cũ ở các điểm sau, làm theo tài liệu này:
  - Bỏ mọi màn và vai trò sinh viên.
  - `WD21301` không phải lớp môn. Bộ lọc: Chuyên ngành > Môn > Lớp môn, thêm lọc Lớp sinh viên.
  - Import có 3 loại theo thứ tự: lớp môn, điểm danh, điểm. Người dùng chọn năm học, học kỳ, cách nhập; tải .xlsx/.csv hoặc dán link Google Sheets; xem trước rồi xác nhận.
- Màu lạnh, nhạt (primary #3B7DC4, accent #3AA6A0, nền #F5F8FB), font Inter. Có sidebar, navbar, chuông thông báo.
- Chữ tiếng Việt, ngắn. Không có phụ đề, lời nhắc nghiệp vụ, câu khuyên.
- API còn thiếu cho giao diện (tên hiển thị thay cho ID, danh sách năm học, chi tiết sinh viên) thì bổ sung.
- Production: Express phục vụ `client/dist`.

## Giai đoạn 3: Thông báo
- Tạo sau khi import thành công: kết quả import, sinh viên mới có nguy cơ trượt, mới có nguy cơ bỏ học. Không tạo trùng khi import lại.
- Mỗi người chỉ đọc được thông báo của mình. Đánh dấu đã đọc.

## Giai đoạn 4: Kiểm tra và chuẩn bị deploy
- Tạo bộ dữ liệu giả khớp nhau (`server/templates/`) đủ các trường hợp: đang học, nguy cơ, cấm thi, đạt, trượt, nguy cơ bỏ học.
- Kiểm tra .xlsx, export, import điểm, Google Sheets. Số liệu dashboard, cảnh báo, export phải khớp nhau.
- Cập nhật `render.yaml` để build cả client. Viết `README.md` các bước deploy. Việc cần tài khoản của tôi (Render, Atlas) thì liệt kê để tôi tự làm.

## Quy ước tạm, cần xác nhận với tôi
- Trạng thái `2` trong file điểm danh = điểm danh bù.
- File điểm theo `server/templates/mau_diem.csv`.
- Môn mới mặc định 18 buổi.
- Chưa rõ ngành của lớp `SD`, và `CH` có phải tiếng Trung.

<API_TASKS>
Before responding to any non-trivial API engineering task — designing, implementing, mocking, testing, monitoring, documenting, or deploying an API or Postman Flow — read `postman/skills/api-builder/SKILL.md` and follow it. It is the default entry point for API work in this repository. Pure questions and trivial one-line edits do not need it.
</API_TASKS>
