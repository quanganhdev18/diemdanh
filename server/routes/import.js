import {requirePeriod} from '../services/periodCatalog.js'
import {notifyImport} from '../services/notices.js'
import {semesterRows} from '../services/report.js'
import Major from '../models/Major.js'
import mongoose from 'mongoose'
import ImportHistory from '../models/ImportHistory.js'
import { allowRoles } from '../middleware/role.js'
import { checkedDate, dateInVietnam, digest, transaction, undoBatch } from '../services/importHistory.js'
import { Router } from 'express'
import multer from 'multer'
import { readSheets } from '../services/excel.js'
import { httpError } from '../services/errors.js'
import { detectImport, importAttendance, importClasses } from '../services/importer.js'

const router = Router()
const upload = multer({ defParamCharset:'utf8',storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })
const importers = { classes: importClasses, attendance: importAttendance }

router.get('/history', async (req, res) => {
  const { type, schoolYear, term, uploadedDate } = req.query
  const filter = {type:{$in:Object.keys(importers)}}
  if(type&&!Object.hasOwn(importers,type))throw httpError(400,'Loại tệp không hỗ trợ')
  if (type) filter.type = String(type)
  if (schoolYear) filter.schoolYear = String(schoolYear)
  if (term) filter.term = String(term)
  if (uploadedDate) {
    const start = new Date(checkedDate(uploadedDate) + 'T00:00:00+07:00')
    filter.uploadedAt = { $gte: start, $lt: new Date(start.getTime() + 86400000) }
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
  const items = await ImportHistory.find(filter).sort({ uploadedAt: -1, _id: -1 }).skip((page - 1) * 20).limit(21).lean()
  res.json({ items: items.slice(0, 20), hasMore: items.length > 20 })
})

router.post('/history/:id/undo', allowRoles('super_admin'), async (req, res) => {
  if(!await ImportHistory.exists({_id:req.params.id,type:{$in:Object.keys(importers)}}))throw httpError(404,'Không tìm thấy lần nhập')
  res.json(await undoBatch(req.params.id, req.user.username))
})

router.post('/:type', upload.single('file'), async (req, res) => {
  const {schoolYear,term,mode,commit,subjectId,classId,block} = req.body ?? {}
  if (!req.file || req.body?.url) throw httpError(400,'Hãy chọn tệp Excel hoặc CSV')
  if (block && !['1','2'].includes(block)) throw httpError(400,'Block không hợp lệ')
  if ([subjectId,classId].some(id=>id&&!mongoose.isObjectIdOrHexString(id))) throw httpError(400,'Môn hoặc lớp không hợp lệ')
  if (!/\.(xlsx|csv)$/i.test(req.file.originalname)) throw httpError(400,'Chỉ nhận tệp XLSX hoặc CSV')
  let sheets
  try { sheets = readSheets(req.file.buffer) }
  catch { throw httpError(400,'Không đọc được tệp. Kiểm tra định dạng XLSX hoặc CSV.') }
  const type = detectImport(sheets)
  if(req.params.type!=='auto' && req.params.type!==type) throw httpError(400,'Loại tệp không khớp')
  if(req.body.dataDate && checkedDate(req.body.dataDate)>dateInVietnam())throw httpError(400,'Ngày chốt dữ liệu không được ở tương lai')
  if(String(commit)==='true'&&!req.body.previewId)throw httpError(400,'Cần xem trước tệp trước khi xác nhận')
  const options = {
    filename:req.file.originalname,
    majors:type==='attendance'?await Major.find({}).lean():[],
    subjectId,classId,block:Number(block)||null,
    schoolYear, term, type, user: req.user, uploadedAt: new Date(),
    dataDate: checkedDate(req.body?.dataDate ?? dateInVietnam()),
    batch: new mongoose.Types.ObjectId(), sourceHash: digest([sheets,block,subjectId,classId]),
    overwrite: mode === 'overwrite', dryRun: String(commit) !== 'true',
    previewId: req.body?.previewId,
  }
  const run=async session=>{
    await requirePeriod(schoolYear,term,session)
    const before=options.dryRun?[]:await semesterRows(options,null,session)
    const result=await importers[type](sheets,{...options,session})
    if(result.committed && (result.summary.added || result.summary.overwritten)){
      await notifyImport(options,before,session)
    }
    return result
  }
  res.json({type,...(options.dryRun ? await run(null) : await transaction(run))})
})
export default router
