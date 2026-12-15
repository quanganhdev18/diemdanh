import {attendancePolicy} from '../rules/status.js'
import Student from '../models/Student.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Subject from '../models/Subject.js'
import { evaluateSubject, STATUS } from '../rules/status.js'
import { toSessions } from '../rules/toSessions.js'
import { periodKey,periodLabel } from '../rules/period.js'
import { httpError } from './errors.js'

export function attempts(records,resetBefore,previousResets=[]) {
  const seen = new Map()
  const rows = records.sort((a,b)=>a.order-b.order)
  for (const row of rows) {
    row.archived = resetBefore!=null && row.order<resetBefore*3
    const era=previousResets.filter(p=>p*3<=row.order).length
    const key=row.subject+'|'+row.archived+'|'+era
    const previous = seen.get(key)
    row.attempt = (previous?.attempt ?? 0)+1
    if (previous) previous.repeated = true
    seen.set(key,row)
  }
  return rows.map(r=>({...r,history:[
    r.archived?'Trước đặt lại':'',
    r.attempt>1 ? 'Học lại lần '+(r.attempt-1) : 'Học lần đầu',
    [STATUS.FAILED,STATUS.BANNED].includes(r.status) ? (r.repeated?'Đã học lại':'Chưa học lại') : '',
  ].filter(Boolean).join(' · ')})).reverse()
}

export async function studentHistory(req,res) {
  const student = await Student.findOne({$and:[{_id:req.params.id},req.scope?.students ?? {}]}).lean()
  if (!student) throw httpError(404,'Không tìm thấy sinh viên')
  const items = await Enrollment.find({student:student._id}).populate({path:'class',populate:{path:'subject',model:Subject},model:CourseClass}).lean()
  const rows = []
  for (const e of items) {
    const c=e.class
    if(!c?.subject) continue
    const {code,name} = c.subject
    const policy=attendancePolicy(c.subject,c)
    const {status} = evaluateSubject({...policy,sessions:toSessions(e.attendance,policy.totalSessions),
      componentScore:e.componentScore,examScore:e.examScore})
    rows.push({subject:code, name, className:c.name, block:c.block,
      period:periodLabel(c.schoolYear,c.term),order:periodKey(c.schoolYear,c.term)*3+(c.block||0),status})
  }
  res.json(attempts(rows,student.resetBefore,student.statusHistory?.filter(h=>h.reset).map(h=>h.period)))
}
