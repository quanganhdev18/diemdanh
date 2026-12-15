import { Router } from 'express'
import { summarize } from '../rules/report.js'
import { semesterRows } from '../services/report.js'

const router = Router()

// GET /api/dashboard?schoolYear=2026-2027&term=Fall&majorId=&subjectId=&classId=&departmentId=&block=
router.get('/', async (req, res) => res.json(summarize(await semesterRows(req.query, req.scope))))

export default router
