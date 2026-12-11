import { Router } from 'express'
import multer from 'multer'
import { readSheets } from '../services/excel.js'
import { httpError } from '../services/errors.js'
import { downloadSheet } from '../services/googleSheet.js'
import { importAttendance, importClasses, importScores } from '../services/importer.js'

const router = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })
const importers = { classes: importClasses, attendance: importAttendance, scores: importScores }

// POST /api/import/:type  (file hoặc url, schoolYear, term, mode, commit=true để ghi)
router.post('/:type', upload.single('file'), async (req, res) => {
  if (!Object.hasOwn(importers, req.params.type)) throw httpError(404, 'Không có loại import này')
  const { url, schoolYear, term, mode, commit } = req.body ?? {}
  if (!req.file && !url) throw httpError(400, 'Thiếu file hoặc đường dẫn Google Sheets')
  const buffer = req.file ? req.file.buffer : await downloadSheet(url)
  res.json(
    await importers[req.params.type](readSheets(buffer), {
      schoolYear,
      term,
      overwrite: mode === 'overwrite',
      dryRun: String(commit) !== 'true',
    }),
  )
})

export default router
