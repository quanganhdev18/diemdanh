import Notification from '../models/Notification.js'
import User from '../models/User.js'
import Department from '../models/Department.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import CourseClass from '../models/CourseClass.js'
import {semesterRows} from './report.js'
import {periodLabel} from '../rules/period.js'

export function newAlerts(before,after){
  const old=new Map(before.map(r=>[r.studentId+'/'+r.classId,r]))
  const dropout=new Set(before.filter(r=>r.dropout).map(r=>r.studentId))
  const results=[]
  for(const r of after){
    if(!r.subjectWarning)continue
    const previous=old.get(r.studentId+'/'+r.classId)
    if(!previous?.subjectWarning||previous.status!==r.status)results.push({row:r,type:'fail_risk'})
    if(r.dropoutReason&&!dropout.has(r.studentId))results.push({row:r,type:'dropout_risk'})
  }
  return results
}

export async function notifyImport(options,before,session){
  const after=await semesterRows(options,null,session)
  const users=await User.find({isLocked:false}).session(session).lean()
  const departments=await Department.find({}).session(session).lean()
  const subjects=await Subject.find({}).session(session).lean()
  const teachers=await Teacher.find({}).session(session).lean()
  const courses=await CourseClass.find({schoolYear:options.schoolYear,term:options.term}).session(session).lean()
  const managers=users.filter(u=>['training','super_admin'].includes(u.role)).map(u=>String(u._id))
  const active=new Set(users.map(u=>String(u._id)))
  const out=[],seen=new Set()
  const term=periodLabel(options.schoolYear,options.term)
  for(const recipient of managers)out.push({recipient,type:'import_result',message:'Đã nhập '+options.filename+' · '+term})
  for(const {row:r,type} of newAlerts(before,after)){
    const subject=subjects.find(s=>String(s._id)===r.subjectId)
    const owner=departments.find(d=>subject?.department?String(d._id)===String(subject.department):d.majors.some(m=>String(m)===String(subject?.major)))
    const home=departments.find(d=>d.majors.some(m=>String(m)===r.majorId))
    const course=courses.find(c=>String(c._id)===r.classId)
    const teacher=teachers.find(t=>String(t._id)===String(course?.teacher))
    for(const recipient of [...managers,home?.head,owner?.head,teacher?.user].filter(Boolean).map(String)){
      const key=[recipient,type,r.studentId,type==='dropout_risk'?'':r.classId].join('/')
      if(!active.has(recipient)||seen.has(key))continue
      seen.add(key)
      const message=[term,r.studentCode,r.subjectCode,type==='dropout_risk'?'Cảnh báo bỏ học':r.status].join(' · ')
      out.push({recipient,student:r.studentId,class:r.classId,type,message})
    }
  }
  if(out.length)await Notification.insertMany(out.map(n=>({...n,batch:options.batch})),{session,ordered:true})
}

export async function eventNotice(event,recipients,text,session){
  const rows=[...new Set(recipients.filter(Boolean).map(String))].map(recipient=>({
    recipient,event:event._id,type:'event',message:event.name+' · '+text
  }))
  if(rows.length)await Notification.insertMany(rows,{session,ordered:true})
}
