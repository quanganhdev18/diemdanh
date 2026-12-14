// Đọc giá trị từ các ô Excel/CSV

export const clean = (v) => String(v ?? '').normalize('NFC').trim()

// 'Trạng Thái (1 là điểm danh, ...)' -> 'trạng thái'
export const headerKey = (v) => clean(v).replace(/\(.*\)/, '').trim().toLowerCase()

// Nhận số ngày của Excel, '2026-12-10' hoặc '10/12/2026'. Trả về 00:00 UTC hoặc null
export function parseDate(v) {
  if (typeof v === 'number') return new Date(Math.floor(v - 25569) * 86400000)
  const s = clean(v)
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  let parts = m && [m[1], m[2], m[3]]
  if (!parts) {
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    parts = m && [m[3], m[2], m[1]]
  }
  if (!parts) return null
  const [y, mo, d] = parts.map(Number)
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? date : null
}

// Ô trống -> null, sai định dạng -> NaN
export function parseScore(v) {
  const s = clean(v).replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return n >= 0 && n <= 10 ? n : NaN
}

// Tìm sheet có đủ cột, trả về các dòng dạng object kèm số dòng
export function readTable(sheets, required) {
  for (const { rows } of sheets) {
    const header = (rows[0] ?? []).map(headerKey)
    if (!required.every((c) => header.includes(c))) continue
    const values = rows
      .slice(1)
      .map((cells, i) => ({
        line: i + 2,
        get: Object.fromEntries(header.map((h, j) => [h, cells[j] ?? ''])),
      }))
      .filter((r) => Object.values(r.get).some((v) => clean(v) !== ''))
    if (values.length) return values
  }
  return null
}
