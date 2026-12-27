import Student from '../models/Student.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Subject from '../models/Subject.js'
import { attendancePolicy, evaluateSubject } from '../rules/status.js'
import { toSessions } from '../rules/toSessions.js'
import { periodKey,periodLabel } from '../rules/period.js'
import { httpError } from './errors.js'

import { transaction } from './importHistory.js'

async function chain(student,session=null){
  const profiles=[student]
  const seen=new Set([student.code])
  let code=student.previousCode
  while(code){
    if(seen.has(code))throw httpError(409,'Liên kết mã sinh viên bị lặp')
    const prev=await Student.findOne({code}).session(session).lean()
    if(!prev||prev.nextCode!==profiles.at(-1).code)throw httpError(409,'Liên kết mã cũ không còn khớp')
    profiles.push(prev)
    seen.add(code)
    code=prev.previousCode
  }
  return profiles
}

export async function changePreviousCode(req,res){
  const input=req.method==='DELETE'?req.query.code:req.body?.code
  const code=typeof input==='string'?input.trim().toUpperCase():''
  if(!/^[A-Z]{2}\d{5}$/.test(code))throw httpError(400,'Mã sinh viên gồm hai chữ cái và năm chữ số')
  const unlink=req.method==='DELETE'
  await transaction(async session=>{
    const current=await Student.findById(req.params.id).session(session)
    if(!current)throw httpError(404,'Không tìm thấy hồ sơ hiện tại')
    if(current.code===code)throw httpError(400,'Mã cũ phải khác mã hiện tại')
    const previous=await Student.findOne({code}).session(session)
    if(!previous)throw httpError(404,'Không tìm thấy hồ sơ mã cũ')
    if(unlink){
      if(current.previousCode!==code||previous.nextCode!==current.code)
        throw httpError(409,'Liên kết đã thay đổi, hãy tải lại trang')
      current.previousCode=undefined
      previous.nextCode=undefined
    }else{
      if(current.previousCode||previous.nextCode)throw httpError(409,'Mã đã được liên kết. Kiểm tra lại hai hồ sơ.')
      const profiles=await chain(previous,session)
      if(profiles.some(p=>p.code===current.code))throw httpError(409,'Không thể tạo vòng liên kết')
      current.previousCode=code
      previous.nextCode=current.code
    }
    await previous.save({session})
    await current.save({session})
  })
  res.status(204).end()
}

export async function studentHistory(req,res) {
  const student = await Student.findOne({$and:[{_id:req.params.id},req.scope?.students ?? {}]}).lean()
  if (!student) throw httpError(404,'Không tìm thấy sinh viên')
  const profiles=req.scope?[student]:await chain(student)
  const codes=new Map(profiles.map(p=>[String(p._id),p.code]))
  const items = await Enrollment.find({student:{$in:profiles.map(p=>p._id)}}).populate({path:'class',populate:{path:'subject',model:Subject},model:CourseClass}).lean()
  const rows = []
  for (const e of items) {
    const c=e.class
    if(!c?.subject) continue
    const {code,name} = c.subject
    const policy=attendancePolicy(c.subject,c)
    const {status,absences,absencePercent,makeups,totalSessions} = evaluateSubject({...policy,sessions:toSessions(e.attendance,policy.totalSessions)})
    rows.push({studentCode:codes.get(String(e.student)),subject:code, name,absences,absencePercent,makeups,totalSessions, className:c.name, block:c.block,
      period:periodLabel(c.schoolYear,c.term),order:periodKey(c.schoolYear,c.term)*3+(c.block||0),status})
  }
  res.json(rows.sort((a,b)=>b.order-a.order))
}
