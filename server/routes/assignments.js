import { registerGallery } from './gallery.js'
import { Router } from 'express'
import multer from 'multer'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Major from '../models/Major.js'
import Department from '../models/Department.js'
import AcademicEvent from '../models/AcademicEvent.js'
import { allowRoles } from '../middleware/role.js'
import { httpError } from '../services/errors.js'

const router = Router()
export const eventAccess = Router()
const admin = allowRoles('super_admin')
const managers = allowRoles('super_admin', 'training')
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } })
function eventFilter(req) {
  return req.user.role === 'department_head' ? { assignee: req.user._id } : {}
}
function title(value) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, 'Thiếu tên')
  return value.trim()
}
async function head(id) {
  if (!mongoose.isObjectIdOrHexString(id) || !await User.exists({ _id: id, role: 'department_head', isLocked: false })) {
    throw httpError(400, 'Người phụ trách không hợp lệ')
  }
  return id
}
router.get('/department-heads', managers, async (req,res) => {
  res.json(await User.find({ role: 'department_head', isLocked: false }).select('username fullName').sort('username').lean())
})
router.get('/departments', admin, async (req,res) => res.json(await Department.find().sort('name').lean()))
async function saveDepartment(req,res) {
  const { name, majors, head: assignee } = req.body ?? {}
  if (!Array.isArray(majors) || !majors.every(id => mongoose.isObjectIdOrHexString(id)) ||
      await Major.countDocuments({ _id: { $in: majors } }) !== majors.length) throw httpError(400, 'Chuyên ngành không hợp lệ')
  const fields = { name: title(name), majors, head: assignee ? await head(assignee) : null }
  if (!req.params.id) return res.status(201).json(await Department.create(fields))
  const item = await Department.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: 'after', runValidators: true })
  if (!item) throw httpError(404,'Không tìm thấy bộ môn')
  res.json(item)
}
router.post('/departments',admin,saveDepartment)
router.put('/departments/:id',admin,saveDepartment)
eventAccess.get('/events', async (req,res) => {
  const events = await AcademicEvent.find(eventFilter(req)).sort({createdAt:-1}).lean()
  res.set('Cache-Control','private, no-store').json(events)
})
router.post('/events', managers, async (req,res) => {
  res.status(201).json(await AcademicEvent.create({ createdByRole: req.user.role, name: title(req.body?.name), assignee: await head(req.body?.assignee) }))
})
router.patch('/events/:id', managers, async (req,res) => {
  const item = await AcademicEvent.findByIdAndUpdate(req.params.id,{ $set: { assignee: await head(req.body?.assignee) } },{returnDocument:'after'})
  if (!item) throw httpError(404,'Không tìm thấy sự kiện')
  res.json(item)
})
eventAccess.get('/events/:id/photo', async (req,res) => {
  const event = await AcademicEvent.findOne({ _id:req.params.id,...eventFilter(req) }).select('+photo')
  if (!event?.photo) throw httpError(404,'Không tìm thấy ảnh')
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).type(event.photo.type).send(event.photo.data)
})
eventAccess.put('/events/:id/photo',upload.single('photo'), async (req,res) => {
  const bytes = req.file?.buffer
  const png = bytes?.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
  if (!png && bytes?.subarray(0,3).toString('hex') !== 'ffd8ff') throw httpError(400,'Chọn ảnh PNG hoặc JPEG')
  const result = await AcademicEvent.updateOne({ _id:req.params.id,...eventFilter(req) },
    { $set: { photo: { data:bytes,type:png?'image/png':'image/jpeg' }, photoUpdatedAt:new Date() } })
  if (!result.matchedCount) throw httpError(404,'Không tìm thấy sự kiện')
  res.status(204).end()
})
registerGallery(eventAccess, eventFilter)
export default router
