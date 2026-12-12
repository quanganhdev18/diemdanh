import { Router } from 'express'
import Student from '../models/Student.js'
import { allowRoles } from '../middleware/role.js'
import { getResource, pickFields, removeItem } from '../services/catalog.js'
import { httpError } from '../services/errors.js'

const router = Router()
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GET /api/catalog/classes?q=COM&term=Fall&page=1
router.get('/:resource', async (req, res) => {
  const { model, search } = getResource(req.params.resource)
  const { q, page = 1, limit = 20, ...query } = req.query
  const searchFilter = pickFields(model, query)
  const filter = req.scope ? { $and: [req.scope[req.params.resource], searchFilter] } : searchFilter
  if (q) filter.$or = search.map((f) => ({ [f]: new RegExp(escapeRegex(String(q)), 'i') }))
  const size = Math.min(Math.max(Number(limit) || 20, 1), 200)
  const skip = (Math.max(Number(page) || 1, 1) - 1) * size
  const [items, total] = await Promise.all([
    model.find(filter).sort({ [search[0]]: 1 }).skip(skip).limit(size).lean(),
    model.countDocuments(filter),
  ])
  res.json({ items, total })
})

router.get('/students/:id', async (req, res) => {
  const student = await (req.scope ? Student.findOne({ _id: req.params.id, ...req.scope.students }) : Student.findById(req.params.id)).lean()
  if (!student) throw httpError(404, 'Không tìm thấy sinh viên')
  res.json(student)
})

router.use(allowRoles('super_admin', 'training'))

router.post('/:resource', async (req, res) => {
  const { model } = getResource(req.params.resource)
  res.status(201).json(await model.create(pickFields(model, req.body)))
})

router.patch('/:resource/:id', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const doc = await model.findById(req.params.id)
  if (!doc) throw httpError(404, 'Không tìm thấy')
  doc.set(pickFields(model, req.body))
  res.json(await doc.save())
})

router.delete('/:resource/:id', async (req, res) => {
  await removeItem(req.params.resource, req.params.id)
  res.status(204).end()
})

export default router
