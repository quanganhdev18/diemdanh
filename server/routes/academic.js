import {calendar,savePeriod} from '../services/academicChanges.js'
import Department from '../models/Department.js'
import {departmentLabel} from '../services/basicDepartment.js'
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
    Subject.find(req.scope?.subjects ?? {}).select('code name major majors department shared block').sort('code').lean(),
    Major.find(req.scope?.majors ?? {}).select('name').sort('name').lean(),
    StudentGroup.find(req.scope?.groups ?? {}).select('code major').sort('code').lean(),
    Teacher.find(req.scope?.teachers ?? {}).select('username fullName user').sort('username').lean(),
    Room.find(req.scope?.rooms ?? {}).select('code').sort('code').lean(),
  ])
  const {periods,current}=await calendar()
  const visible=new Set(majors.map(m=>String(m._id)))
  const departments=await Department.find(req.scope?{majors:{$in:majors.map(m=>m._id)}}:{}).select('name code majors').lean()
  if(req.scope)for(const d of departments)d.majors=d.majors.filter(id=>visible.has(String(id)))
  for(const d of departments)d.name=departmentLabel(d)
  const years=[...new Set([...classes,...periods].map(c=>c.schoolYear))].sort().reverse()
  res.json({ classes, subjects, majors, groups, teachers, rooms, years,departments,periods,current })
})
router.get('/records', async (req, res) => res.json(await semesterRows(req.query, req.scope)))
router.put('/periods',allowRoles('super_admin','training'),savePeriod)
router.patch('/notifications/:id/read',async(req,res)=>{
  const notice=await Notification.findOneAndUpdate({_id:req.params.id,recipient:req.user._id},{$set:{readAt:new Date()}},{returnDocument:'after'})
  if(!notice)return res.status(404).json({error:'Không tìm thấy thông báo'})
  res.json(notice)
})
router.get('/notifications', async (req, res) => {
  res.json(await Notification.find({ recipient: req.user._id, ...req.scope?.notifications }).sort({ createdAt: -1 }).lean())
})
export default router
