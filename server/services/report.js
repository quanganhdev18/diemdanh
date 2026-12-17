import {isAllPeriods} from '../rules/period.js'
import Department from '../models/Department.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Major from '../models/Major.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Subject from '../models/Subject.js'
import { buildRows, filterRows } from '../rules/report.js'
import { httpError } from './errors.js'

// Read the entire term for students in scope. Restrict rows before returning data.
export async function semesterRows(query, scope, session=null) {
  const {schoolYear,term}=query
  if(!schoolYear||!term)throw httpError(400,'Cần schoolYear và term')
  async function load(model,filter){
    const q=model.find(filter)
    return (session?q.session(session):q).lean()
  }
  const classes=await load(CourseClass,isAllPeriods(query)?{}:{schoolYear:String(schoolYear),term:String(term)})
  const filter={class:{$in:classes.map(c=>c._id)}}
  const own=new Set(), taught=new Set(scope?.classes._id.$in.map(String))
  if(scope){
    for(const id of await Student.distinct('_id',scope.students))own.add(String(id))
    const enrolled=scope.head?await Enrollment.distinct('student',{class:{$in:classes.filter(c=>taught.has(String(c._id))).map(c=>c._id)}}):[]
    filter.student={$in:[...own,...enrolled]}
  }
  const enrollments=await load(Enrollment,filter)
  const students=await load(Student,{_id:{$in:enrollments.map(e=>e.student)}})
  const subjects=await load(Subject,{_id:{$in:classes.map(c=>c.subject)}})
  const majors=await load(Major,{})
  const groups=await load(StudentGroup,{_id:{$in:students.map(s=>s.group).filter(Boolean)}})
  let rows=buildRows({enrollments,students,classes,subjects,majors,groups})
  if(scope){
    rows=rows.filter(r=>taught.has(r.classId)||(scope.head&&own.has(r.studentId)))
    for(const r of rows){
      r.profileAllowed=own.has(r.studentId)
      r.canMakeup=!scope.head&&taught.has(r.classId)
      if(!r.profileAllowed){r.sessions=[];r.details=[];r.corrections=[]}
    }
  }
  if(query.departmentId){
    const division=await Department.findById(String(query.departmentId)).select('majors').lean()
    const ids=new Set(division?.majors.map(String))
    rows=rows.filter(r=>ids.has(r.majorId))
  }
  return filterRows(rows,query)
}
