import mongoose from 'mongoose'
import ImportHistory from '../models/ImportHistory.js'
import { allowRoles } from '../middleware/role.js'
import { checkedDate, dateInVietnam, digest, transaction, undoBatch } from '../services/importHistory.js'
import { Router } from 'express'
import multer from 'multer'
import { readSheets } from '../services/excel.js'
import { httpError } from '../services/errors.js'
import { downloadSheet } from '../services/googleSheet.js'
import { importAttendance, importClasses, importScores } from '../services/importer.js'

const router = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })
const importers = { classes: importClasses, attendance: importAttendance, scores: importScores }

router.get('/history', async (req, res) => {
  const { type, schoolYear, term, uploadedDate } = req.query
  const filter = {}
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
  res.json(await undoBatch(req.params.id, req.user.username))
})

router.post('/:type', upload.single('file'), async (req, res) => {
  if (!Object.hasOwn(importers, req.params.type)) throw httpError(404, 'Không có loại import này')
  const { url, schoolYear, term, mode, commit } = req.body ?? {}
  if (!req.file && !url) throw httpError(400, 'Thiếu file hoặc đường dẫn Google Sheets')
  const buffer = req.file ? req.file.buffer : await downloadSheet(url)
  const sheets = readSheets(buffer)
  const type = req.params.type
  const options = {
    schoolYear, term, type, user: req.user, uploadedAt: new Date(),
    dataDate: checkedDate(req.body?.dataDate ?? dateInVietnam()),
    batch: new mongoose.Types.ObjectId(), sourceHash: digest(sheets),
    overwrite: mode === 'overwrite', dryRun: String(commit) !== 'true',
    previewId: req.body?.previewId,
  }
  const run = session => importers[type](sheets, { ...options, session })
  res.json(options.dryRun ? await run(null) : await transaction(run))
})
export default router
