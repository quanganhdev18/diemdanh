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
    CourseClass.find().select('name subject term schoolYear').sort('name').lean(),
    Subject.find().select('code name major').sort('code').lean(),
    Major.find().select('name').sort('name').lean(),
    StudentGroup.find().select('code major').sort('code').lean(),
    Teacher.find().select('username fullName').sort('username').lean(),
    Room.find().select('code').sort('code').lean(),
  ])
  const years = [...new Set(classes.map(item => item.schoolYear))].sort().reverse()
  res.json({ classes, subjects, majors, groups, teachers, rooms, years })
})
router.get('/records', async (req, res) => res.json(await semesterRows(req.query)))
router.get('/notifications', async (req, res) => {
  res.json(await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).lean())
})
export default router
