import {seedPeriods,samplePeriods} from './periodCatalog.js'
import User from '../models/User.js'
import Setting from '../models/Setting.js'
import Department from '../models/Department.js'
import Major from '../models/Major.js'
import StudentGroup from '../models/StudentGroup.js'
import Student from '../models/Student.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import Room from '../models/Room.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import EventPhoto from '../models/EventPhoto.js'
import Notification from '../models/Notification.js'
import ScheduleChange from '../models/ScheduleChange.js'
import ImportHistory,{ImportChange} from '../models/ImportHistory.js'
import { ensureAccounts } from './provisionAccounts.js'
import { transaction, dateInVietnam } from './importHistory.js'
import { detectImport, importClasses, importAttendance, importScores } from './importer.js'
import { freshData, lecturerName, fallRows } from '../templates/fresh.js'
import { id } from '../templates/demo.js'
import { summarize } from '../rules/report.js'

export const models={majors:Major,groups:StudentGroup,students:Student,subjects:Subject,
  teachers:Teacher,rooms:Room,departments:Department,classes:CourseClass,enrollments:Enrollment,
  events:AcademicEvent,photos:EventPhoto,archives:EventArchive,notices:Notification,scheduleChanges:ScheduleChange}
const resetModels=[ImportChange,ImportHistory,...Object.values(models)]
const accounts={head:'truongbomon',training:'quanlydaotao',admin:'superadmin',lecturer:lecturerName}

export async function validateSeed(data) {
  for(const [key,Model] of Object.entries(models)){
    for(const doc of data[key])await new Model(doc).validate()
  }
  return {periods:samplePeriods(data.classes),counts:Object.fromEntries(Object.keys(models).map(key=>[key,data[key].length])),
    fall2026:summarize(fallRows(data))}
}

export async function previewFresh(){
  const users=Object.fromEntries(Object.entries(accounts).map(([role,username])=>
    [role,{_id:id(username),username,role}]))
  return validateSeed(freshData(users))
}

// Replay three changes through the normal import services so undo has real snapshots.
export function prepareImports(data){
  const c=data.classes[0],s=data.subjects[0],student=data.students[4]
  const e=data.enrollments.find(e=>e.class.equals(c._id)&&e.student.equals(student._id))
  const iso=d=>d.toISOString().slice(0,10)
  const rows=[
    [['Tên lớp','Mã môn','Ngày bắt đầu','Ngày kết thúc','Số lượng sinh viên'],
      [c.name,s.code,iso(c.startDate),iso(c.endDate),c.declaredSize]],
    [['Mã sinh viên','Họ và tên','Tên lớp','Mã môn','Ngày học','Ca học','Trạng thái','Giảng viên','Tên phòng'],
      [student.code,student.fullName,data.groups[0].code,s.code,iso(e.attendance.at(-1).date),c.shift,1,lecturerName,data.rooms[0].code]],
    [['Mã sinh viên','Mã môn','Lớp môn','Điểm thành phần','Điểm thi'],
      [student.code,s.code,c.name,e.componentScore,e.examScore]],
  ]
  delete c.declaredSize
  e.attendance.pop()
  e.componentScore=e.examScore=null
  return rows.map(rows=>[{rows}])
}

export async function writeFresh(session){
  await Setting.updateOne({key:'system'},{$inc:{accountRevision:1}},{session})
  const created=await ensureAccounts(session,[[lecturerName,'lecturer']])
  const users={}
  for(const [role,username] of Object.entries(accounts)){
    users[role]=await User.findOne({username}).session(session)
    if(!users[role] || users[role].isLocked)throw new Error('ACCOUNT_UNAVAILABLE')
  }
  const data=freshData(users)
  const report=await validateSeed(data)
  await seedPeriods(data.classes,session)
  const imports=prepareImports(data)
  for(const Model of resetModels)await Model.deleteMany({}, {session})
  for(const [key,Model] of Object.entries(models)){
    await Model.insertMany(data[key],{session,ordered:true})
  }
  const c=data.classes[0]
  const handlers={classes:importClasses,attendance:importAttendance,scores:importScores}
  for(const sheets of imports){
    const type=detectImport(sheets)
    const result=await handlers[type](sheets,{type,session,schoolYear:c.schoolYear,term:c.term,
      block:c.block,classId:String(c._id),user:users.training,batch:id('batch/'+type),
      uploadedAt:new Date(),dataDate:dateInVietnam(),dryRun:false,overwrite:false})
    if(!result.committed) throw new Error('IMPORT_FAILED')
  }
  const saved=await Enrollment.findOne({student:data.students[4]._id,class:c._id}).session(session)
  if(saved?.attendance.length!==9 || saved.componentScore!==8 || saved.examScore!==7 ||
    await ImportHistory.countDocuments({}).session(session)!==3) throw new Error('VERIFY_FAILED')
  return {created,report}
}

export async function seedFresh(){
  await Promise.all([...resetModels,User,Setting].map(model=>model.init()))
  return transaction(writeFresh)
}
