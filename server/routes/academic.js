import {historyActor} from '../services/historyActor.js'
import {studentStatuses} from '../models/Student.js'
import {calendar,savePeriod} from '../services/academicChanges.js'
import Department from '../models/Department.js'
import {departmentLabel} from '../services/basicDepartment.js'
import { allowRoles } from '../middleware/role.js'
import { Router } from 'express'
import CourseClass from '../models/CourseClass.js'
import Subject from '../models/Subject.js'
import Major from '../models/Major.js'
import Enrollment from '../models/Enrollment.js'
import {httpError} from '../services/errors.js'
import Teacher from '../models/Teacher.js'
import Notification from '../models/Notification.js'
import { semesterRows } from '../services/report.js'

const router = Router()
router.get('/options', async (req, res) => {
  const [classes, subjects, majors, teachers] = await Promise.all([
    CourseClass.find(req.scope?.classes ?? {}).select('name subject term schoolYear block').sort('name').lean(),
    Subject.find(req.scope?.subjects ?? {}).select('code name major majors department shared block').sort('code').lean(),
    Major.find(req.scope?.majors ?? {}).select('name').sort('name').lean(),
    Teacher.find(req.scope?.teachers ?? {}).select('username fullName email user').sort('username').lean(),
  ])
  const {periods,current}=await calendar()
  const visible=new Set(majors.map(m=>String(m._id)))
  const departments=await Department.find(req.scope?{majors:{$in:majors.map(m=>m._id)}}:{}).select('name code majors').lean()
  if(req.scope)for(const d of departments)d.majors=d.majors.filter(id=>visible.has(String(id)))
  for(const d of departments)d.name=departmentLabel(d)
  const years=[...new Set(periods.map(c=>c.schoolYear))].sort().reverse()
  res.json({ classes, subjects, majors, teachers, years,departments,periods,current,studentStatuses })
})
router.patch('/attendance/:id',allowRoles('lecturer','training','super_admin'),async(req,res)=>{
  const {action,date,shift}=req.body??{}
  const e=await Enrollment.findById(req.params.id).lean()
  if(!e)throw httpError(404,'Không tìm thấy lượt đăng ký')
  const course=await CourseClass.findById(e.class).lean()
  const lecturer=req.user.role==='lecturer'
  if(lecturer&&(req.user.access==='event'||!course?.teacher||!await Teacher.exists({_id:course.teacher,user:req.user._id})))
    throw httpError(403,'Bạn không trực tiếp dạy lớp này')
  const item=e.attendance.find(a=>a.shift===shift&&+a.date===Date.parse(date))
  const reason=action==='reason'?String(req.body.reason??'').trim():item?.absenceReason
  if(item?.status!=='absent'||!['reason','makeup','restore'].includes(action))throw httpError(400,'Chọn một buổi vắng')
  if(action==='makeup'&&!lecturer)throw httpError(403,'Chỉ giảng viên dạy lớp được xác nhận bù')
  if(action!=='restore'&&(!reason||reason.length>300))throw httpError(400,'Cần ghi nhận lý do vắng trước')
  const to=action==='restore'?'present':action==='makeup'?'makeup':'absent'
  const filter={_id:e._id,updatedAt:e.updatedAt,attendance:{$elemMatch:{date:item.date,shift,status:'absent'}}}
  if(action==='makeup'){
    if(e.attendance.some(a=>a.status==='makeup'))throw httpError(409,'Đã dùng lượt điểm danh bù')
    filter['attendance.status']={$ne:'makeup'}
  }
  const change={'attendance.$[lesson].status':to,'attendance.$[lesson].absenceReason':reason}
  if(action!=='reason')change['attendance.$[lesson].adjusted']=true
  const audit={date:item.date,shift,action,from:'absent',to,reason,...historyActor(req.user),at:new Date()}
  const result=await Enrollment.updateOne(filter,{$set:change,$push:{corrections:audit}},
    {arrayFilters:[{'lesson.date':item.date,'lesson.shift':shift,'lesson.status':'absent'}]})
  if(!result.matchedCount)throw httpError(409,'Đã dùng lượt bù hoặc dữ liệu đã thay đổi. Tải lại trang.')
  res.json(audit)
})
router.get('/records', async (req, res) => res.json(await semesterRows(req.query, req.scope)))
router.put('/periods',allowRoles('super_admin','training'),savePeriod)
router.patch('/notifications/:id/read',async(req,res)=>{
  const notice=await Notification.findOneAndUpdate({_id:req.params.id,recipient:req.user._id},{$set:{readAt:new Date()}},{returnDocument:'after'})
  if(!notice)return res.status(404).json({error:'Không tìm thấy thông báo'})
  res.json(notice)
})
router.get('/notifications', async (req, res) => {
  res.json(await Notification.find({ recipient: req.user._id,type:req.user.access==='event'?'event':req.user.role==='super_admin'?{$ne:'dropout_risk'}:{$nin:['dropout_risk','cleanup']},message:{$not:/bỏ học|cấm thi|điểm thi|trượt môn/i}, ...req.scope?.notifications }).sort({ createdAt: -1 }).lean())
})
export default router
