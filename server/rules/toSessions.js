// Đổi các bản ghi điểm danh theo ngày thành mảng buổi cho evaluateSubject()
export function toSessions(attendance, totalSessions) {
  const sorted = [...attendance].sort((a, b) => a.date - b.date || a.shift - b.shift)
  return Array.from({ length: totalSessions }, (_, i) => sorted[i]?.status ?? null)
}
