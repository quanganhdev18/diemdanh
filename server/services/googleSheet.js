import { httpError } from './errors.js'

// Sheet phải bật "Bất kỳ ai có đường liên kết đều xem được"
export async function downloadSheet(url) {
  const id = String(url).match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/)?.[1]
  if (!id) throw httpError(400, 'Đường dẫn Google Sheets không hợp lệ')
  const response = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`)
  const buffer = Buffer.from(await response.arrayBuffer())
  if (!response.ok || buffer.subarray(0, 2).toString() !== 'PK') {
    throw httpError(400, 'Không tải được sheet, hãy kiểm tra quyền chia sẻ')
  }
  if (buffer.length > 5 * 1024 * 1024) throw httpError(400, 'Sheet lớn hơn 5 MB')
  return buffer
}
