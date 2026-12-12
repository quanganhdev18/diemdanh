import { Router } from 'express'
import { reasonOf, WARNING_TYPES } from '../rules/report.js'
import { httpError } from '../services/errors.js'
import { semesterRows } from '../services/report.js'

const router = Router()

// GET /api/warnings?schoolYear=2026-2027&term=Fall&type=risk|failed|dropout
router.get('/', async (req, res) => {
  const type = String(req.query.type ?? 'risk')
  if (!Object.hasOwn(WARNING_TYPES, type)) throw httpError(400, 'type: risk, failed hoặc dropout')
  const rows = (await semesterRows(req.query, req.scope)).filter(WARNING_TYPES[type])
  res.json(rows.map((r) => ({ ...r, reason: reasonOf(r, type) })))
})

export default router
