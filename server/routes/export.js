import { Router } from 'express'
import { reasonOf, WARNING_TYPES } from '../rules/report.js'
import { writeWorkbook } from '../services/excel.js'
import { httpError } from '../services/errors.js'
import { semesterRows } from '../services/report.js'

const router = Router()

// GET /api/export?schoolYear=...&term=...  (thêm type=risk|failed|dropout để xuất cảnh báo)
router.get('/', async (req, res) => {
  const type = req.query.type ? String(req.query.type) : null
  if (type && !Object.hasOwn(WARNING_TYPES, type)) throw httpError(400, 'type không hợp lệ')
  let rows = await semesterRows(req.query, req.scope)
  rows=rows.filter(r=>!r.inactive)
  if (type) rows = rows.filter(WARNING_TYPES[type])

  const header = ['Mã SV', 'Họ tên', 'Lớp SV', 'Lớp môn', 'Mã môn', 'Số buổi vắng', 'Tổng số buổi',
    'Điểm thành phần', 'Điểm thi', 'Điểm tổng kết', 'Trạng thái', 'Cảnh báo bỏ học']
  if (type) header.push('Lý do')
  const data = rows.map((r) => {
    const line = [r.studentCode, r.fullName, r.groupCode, r.className, r.subjectCode, r.absences,
      r.totalSessions, r.componentScore, r.examScore, r.finalScore, r.status, r.dropout ? 'Có' : '']
    if (type) line.push(reasonOf(r, type))
    return line
  })

  res.attachment('bao-cao.xlsx').send(writeWorkbook('Báo cáo', [header, ...data]))
})

export default router
