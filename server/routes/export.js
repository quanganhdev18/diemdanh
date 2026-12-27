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
  if (type) rows = rows.filter(WARNING_TYPES[type])

  const header=['Mã SV','Họ tên','Khóa','Chuyên ngành','Học kỳ','Block','Mã lớp','Mã môn','Số buổi vắng','Tỷ lệ vắng','Tổng số buổi','Trạng thái']
  if (type) header.push('Lý do')
  const data = rows.map((r) => {
    const line=[r.studentCode,r.fullName,r.cohort,r.majorName,r.period,r.block,r.className,r.subjectCode,r.absences,r.absencePercent/100,r.totalSessions,r.status]
    if (type) line.push(reasonOf(r, type))
    return line
  })

  res.attachment('bao-cao.xlsx').send(writeWorkbook('Báo cáo', [header, ...data],header.indexOf('Tỷ lệ vắng')))
})

export default router
