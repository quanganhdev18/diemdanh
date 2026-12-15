// Đổi các bản ghi điểm danh theo ngày thành mảng buổi cho evaluateSubject()
export function toSessions(attendance, totalSessions) {
  const sorted = [...attendance].sort((a, b) => a.date - b.date || a.shift - b.shift)
  // Tránh cấp phát hàng triệu ô trống khi nhập nhầm tổng số buổi.
  const length = totalSessions > 1000 ? Math.min(sorted.length,totalSessions) : totalSessions
  return Array.from({length},(_,i)=>sorted[i]?.status ?? null)
}
