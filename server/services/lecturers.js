import {randomBytes} from 'node:crypto'
import Teacher from '../models/Teacher.js'
import User from '../models/User.js'
import CourseClass from '../models/CourseClass.js'
import AcademicEvent from '../models/AcademicEvent.js'
import Department from '../models/Department.js'
import {calendar} from './academicChanges.js'
import {accountTransaction,hashPassword} from './accounts.js'
import {httpError} from './errors.js'

export function schoolEmail(value){
  const email=String(value??'').trim().toLowerCase()
  if(!/^[a-z0-9]+(?:[._+-][a-z0-9]+)*@(?:fpt|fe)\.edu\.vn$/.test(email))
    throw httpError(400,'Email phải có đuôi @fpt.edu.vn hoặc @fe.edu.vn')
  return email
}

export async function teacherAccess(ids){
  const {current}=await calendar()
  const result=new Map()
  if(!current||!ids.length)return result
  const {schoolYear,term}=current
  const teachers=await Teacher.find({user:{$in:ids}}).lean()
  const teaching=await CourseClass.distinct('teacher',{schoolYear,term,teacher:{$in:teachers.map(t=>t._id)}})
  const assigned=new Set(teaching.map(String))
  for(const t of teachers)if(assigned.has(String(t._id)))result.set(String(t.user),'teaching')
  const events=await AcademicEvent.find({deletedAt:null,schoolYear,term,lecturer:{$in:ids},state:{$ne:'cancelled'}}).lean()
  for(const event of events){
    if(!result.has(String(event.lecturer)) && await Department.exists({head:event.assignee,lecturers:event.lecturer}))
      result.set(String(event.lecturer),'event')
  }
  return result
}

export async function checkAccess(user){
  if(user.role!=='lecturer')return
  const access=(await teacherAccess([user._id])).get(String(user._id))
  if(!access)throw httpError(403,'Tài khoản không hoạt động. Bạn chưa được giao lớp hoặc sự kiện trong học kỳ hiện tại.')
  user.access=access
}

export async function createLecturer(body,teacherId,googleOnly=false){
  const email=schoolEmail(body.email)
  if(googleOnly && !email.endsWith('@fpt.edu.vn'))throw httpError(400,'Cần email @fpt.edu.vn')
  const fullName=String(body.fullName??'').trim()
  if(!fullName)throw httpError(400,'Nhập họ tên giảng viên')
  const password='Aa2'+randomBytes(16).toString('base64url')
  const passwordHash=await hashPassword(password)
  return accountTransaction(async session=>{
    if(await User.exists({$or:[{email},{username:email}]}).session(session))throw httpError(409,'Email đã có tài khoản')
    const [user]=await User.create([{googleEnabled:googleOnly,username:email,email,fullName,role:'lecturer',passwordHash,mustChangePassword:true}],{session})
    const filter=teacherId?{_id:teacherId}:{username:email}
    const teacher=await Teacher.findOneAndUpdate({...filter,user:null},{$set:{user:user._id,email,fullName}},
      {session,upsert:!teacherId,returnDocument:'after',runValidators:true})
    if(!teacher)throw httpError(409,'Hồ sơ đã liên kết hoặc không tồn tại')
    return googleOnly ? {teacher} : {teacher,credentials:{fullName,username:email,email,password}}
  })
}
