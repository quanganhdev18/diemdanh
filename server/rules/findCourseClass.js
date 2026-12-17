// File điểm danh chỉ có lớp sinh viên và mã môn, nên phải tìm lớp môn theo ngày, ca, giảng viên.
// classes: các lớp môn ĐÃ LỌC theo mã môn. Trả về null nếu không xác định được duy nhất.
export function findCourseClass(classes, { date, shift, teacherId }) {
  let found = classes.filter((c) => c.startDate <= date && date <= c.endDate)
  if (found.length > 1) found = found.filter((c) => c.shift === shift)
  if (found.length > 1 && teacherId) found = found.filter((c) => c.teacherId === teacherId)
  return found.length === 1 ? found[0] : null
}
