import { allowRoles } from '../middleware/role.js'
import { Router } from 'express'
import CourseClass from '../models/CourseClass.js'
import Subject from '../models/Subject.js'
import Major from '../models/Major.js'
import StudentGroup from '../models/StudentGroup.js'
import Room from '../models/Room.js'
import Teacher from '../models/Teacher.js'
import Notification from '../models/Notification.js'
import { semesterRows } from '../services/report.js'

const router = Router()
router.get('/options', async (req, res) => {
  const [classes, subjects, majors, groups, teachers, rooms] = await Promise.all([
    CourseClass.find(req.scope?.classes ?? {}).select('name subject term schoolYear block').sort('name').lean(),
    Subject.find(req.scope?.subjects ?? {}).select('code name major block').sort('code').lean(),
    Major.find(req.scope?.majors ?? {}).select('name').sort('name').lean(),
    StudentGroup.find(req.scope?.groups ?? {}).select('code major').sort('code').lean(),
    Teacher.find(req.scope?.teachers ?? {}).select('username fullName').sort('username').lean(),
    Room.find(req.scope?.rooms ?? {}).select('code').sort('code').lean(),
  ])
  const years = [...new Set(classes.map(item => item.schoolYear))].sort().reverse()
  res.json({ classes, subjects, majors, groups, teachers, rooms, years })
})
router.get('/records', async (req, res) => res.json(await semesterRows(req.query, req.scope)))
router.get('/notifications', allowRoles('super_admin','training'), async (req, res) => {
  res.json(await Notification.find({ recipient: req.user._id, ...req.scope?.notifications }).sort({ createdAt: -1 }).lean())
})
export default router
