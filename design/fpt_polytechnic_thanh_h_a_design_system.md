---
name: "FPT Polytechnic Thanh Hóa — Hệ thống Quản lý Đào tạo"
description: "Hệ thống thiết kế sáng, dịu mắt, chuyên nghiệp dành cho Phòng Đào tạo FPT Polytechnic Thanh Hóa quản lý chuyên cần và điểm số sinh viên từ dữ liệu Excel / Google Sheets."
---

## Overview

Hệ thống thiết kế dành cho ứng dụng web nội bộ của **Phòng Đào tạo — FPT Polytechnic Thanh Hóa**, phục vụ tra cứu, theo dõi chuyên cần và kết quả học tập của sinh viên từ các tệp Excel / Google Sheets được nhập lên hệ thống.

Phong cách **Corporate / Modern** tối giản, phẳng (flat), sử dụng tông màu xanh dương dịu (`#3B7DC4`) kết hợp xanh ngọc (`#3AA6A0`) trên nền xám xanh nhạt (`#F5F8FB`) và thẻ trắng (`#FFFFFF`). Giao diện ưu tiên độ rõ nét của bảng biểu, trạng thái học vụ dễ nhận biết và tuyệt đối không có tính năng nhập/chỉnh sửa điểm hay điểm danh trực tiếp.

## Colors

Bảng màu giữ nguyên các màu thương hiệu và bề mặt theo yêu cầu, kết hợp các sắc độ từ bảng màu chuẩn để đảm bảo độ tương phản WCAG AA (>= 4.5:1) cho toàn bộ văn bản và nút bấm:

- **Brand Primary (`#3B7DC4`) & Primary (`#0F60A6`):** `#3B7DC4` dùng cho biểu tượng, đường viền nhấn, liên kết trên nền sáng; `#0F60A6` dùng làm nền nút hành động chính với chữ trắng `#FFFFFF`.
- **Accent Teal (`#3AA6A0`):** Điểm nhấn phụ cho thẻ thông tin, huy hiệu hệ thống và biểu đồ.
- **Surfaces & Borders:** Nền trang `#F5F8FB`, nền thẻ `#FFFFFF`, viền `#DDE5EE`, chữ chính `#243447`.
- **Status (Muted):** Đạt (xanh lá dịu), Nguy cơ (vàng hổ phách dịu), Cấm thi / Trượt môn (đỏ dịu), Chưa có điểm (xám trung tính).

```yaml
colors:
  brand-primary: "#3B7DC4"
  accent-teal: "#3AA6A0"
  surface-bg: "#F5F8FB"
  surface: "#FFFFFF"
  on-surface: "#243447"
  on-surface-muted: "#506074"
  surface-subtle: "#F1F5F9"
  border: "#DDE5EE"
  border-strong: "#B7C8E0"
  placeholder-bar: "#CBD5E1"
  primary: "#0F60A6"
  on-primary: "#FFFFFF"
  primary-container: "#EAF1FF"
  on-primary-container: "#00315B"
  secondary: "#006A66"
  on-secondary: "#FFFFFF"
  secondary-container: "#E0F5F4"
  on-secondary-container: "#003735"
  status-dat-bg: "#E8F5EE"
  status-dat-text: "#176B4B"
  status-nguy-co-bg: "#FEF3E2"
  status-nguy-co-text: "#9B4500"
  status-cam-thi-bg: "#FDECEC"
  status-cam-thi-text: "#AA3436"
  status-chua-co-diem-bg: "#EEF2F6"
  status-chua-co-diem-text: "#505F76"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFEDEA"
  on-error-container: "#93000A"
```

## Typography

Toàn bộ giao diện sử dụng font **Inter** với thang kích thước rõ ràng, hỗ trợ tiếng Việt đầy đủ và `tabular-nums` cho các cột mã số, tỷ lệ chuyên cần và điểm số.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

Bố cục ứng dụng desktop chuẩn gồm thanh điều hướng trái có thể thu gọn (collapsible sidebar) và thanh điều hướng trên (top navbar: breadcrumb, bộ chọn Năm học, bộ chọn Học kỳ Spring/Summer/Fall, chuông thông báo kèm huy hiệu số, menu tài khoản). Các màn hình xác thực (Đăng nhập, Đổi mật khẩu lần đầu) sử dụng bố cục thẻ căn giữa trên nền `#F5F8FB`, không có sidebar.

Thang khoảng cách dựa trên bội số của `4px` / `8px`:

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Thiết kế phẳng, sạch sẽ. Phân cấp bề mặt chủ yếu bằng độ tương phản giữa nền trang (`#F5F8FB`), thẻ trắng (`#FFFFFF`) và đường viền mảnh `1px solid #DDE5EE`, kết hợp bóng đổ rất nhẹ (`0 1px 3px rgba(36, 52, 71, 0.06)`) cho thẻ chính và hộp thoại. Không dùng hiệu ứng kính mờ (`backdrop-blur`) hay bóng đổ đậm.

## Shapes

Bo góc thống nhất `8px` cho thẻ, nút bấm, ô nhập liệu và bảng biểu; `6px` cho thành phần nhỏ bên trong; `9999px` cho huy hiệu trạng thái (pill badge).

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Chuyển động nhanh, dứt khoát và tiết chế. Phản hồi hover/focus diễn ra trong `150ms` để giao diện có cảm giác phản hồi tức thì mà không gây xao nhãng.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Ngôn ngữ:** 100% tiếng Việt, trừ tên học kỳ theo quy ước học vụ (`Spring`, `Summer`, `Fall`) và các mã lớp/môn/sinh viên (`PA00001`, `WD21301`, `WEB101`).
- **Giọng văn:** Rõ ràng, hành chính học vụ chuẩn mực, ngắn gọn, không dùng khẩu hiệu hay từ ngữ tiếp thị.
- **Quy tắc dữ liệu nghiêm ngặt:** Không tự ý thêm tính năng, tên ứng dụng, khẩu hiệu, tên người thật hay tên môn học tự bịa. Họ tên người hiển thị dưới dạng thanh giữ chỗ màu xám (`placeholder-bar`). Không có công cụ chấm điểm hay điểm danh trực tiếp.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
