import mongoose from 'mongoose'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Subject from '../models/Subject.js'
import {attendancePolicy,validPolicy} from '../rules/status.js'
import {httpError} from './errors.js'

export function checkPolicy(fields) {
  if(!validPolicy(fields)) throw httpError(400,'Nhập số buổi nguyên dương. Số buổi vắng và bù tối đa phải là số nguyên từ 0 đến tổng số buổi.')
}

export function planPolicyChange(enrollments,previous,next){
  const completed=[], active=[]
  for(const [id,rows] of Map.groupBy(enrollments,e=>String(e.class))){
    if(rows.some(e=>e.attendance.length>=previous.totalSessions)){
      completed.push(id)
      continue
    }
    if(rows.some(e=>e.attendance.length>next.totalSessions))
      throw httpError(409,'Số buổi mới thấp hơn số buổi đã điểm danh của lớp đang học')
    if(rows.some(e=>e.attendance.length))active.push(id)
  }
  return {completed,active}
}

export async function updateSubject(doc,fields,confirmed){
  const previous=attendancePolicy(doc)
  const next={...previous,...fields}
  checkPolicy(next)
  if(Object.keys(previous).every(k=>previous[k]===next[k]))return doc.set(next).save()
  return mongoose.connection.transaction(async session=>{
    const current=await Subject.findById(doc._id).session(session)
    if(!current || current.updatedAt?.getTime()!==doc.updatedAt?.getTime())
      throw httpError(409,'Môn đã thay đổi, hãy tải lại trang')
    const ids=await CourseClass.distinct('_id',{subject:doc._id,attendancePolicy:null}).session(session)
    const rows=await Enrollment.find({class:{$in:ids}}).select('class attendance').session(session).lean()
    const {completed,active}=planPolicyChange(rows,previous,next)
    if(active.length && !confirmed)throw httpError(409,'Xác nhận thay đổi quy định cho lớp đang học')
    if(completed.length)await CourseClass.updateMany({_id:{$in:completed}},{$set:{attendancePolicy:previous}},{session})
    return current.set(next).save({session})
  })
}
