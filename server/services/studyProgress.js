import Enrollment from '../models/Enrollment.js'
import CourseClass from '../models/CourseClass.js'
import Subject from '../models/Subject.js'
import {periodKey} from '../rules/period.js'
import {attendancePolicy,evaluateSubject,STATUS} from '../rules/status.js'
import {toSessions} from '../rules/toSessions.js'

// Load only the selected students and their enrolled courses, including previous terms.
export async function studyProgress(students,session=null){
  const result=new Map()
  if(!students.length)return result
  const load=(model,filter,fields)=>{
    const query=model.find(filter,fields)
    return (session?query.session(session):query).lean()
  }
  const entries=await load(Enrollment,{student:{$in:students.map(s=>s._id)}},
    'class student attendance.date attendance.shift attendance.status componentScore examScore')
  if(!entries.length)return result
  const courses=await load(CourseClass,{_id:{$in:entries.map(e=>e.class)}},'schoolYear term subject attendancePolicy')
  const subjects=await load(Subject,{_id:{$in:courses.map(c=>c.subject)}},'code totalSessions maxAbsences makeupLimit')
  const byId=list=>new Map(list.map(item=>[String(item._id),item]))
  const classes=byId(courses),catalog=byId(subjects)
  for(const e of entries){
    const c=classes.get(String(e.class))
    const s=c && catalog.get(String(c.subject))
    if(!s)continue
    const policy=attendancePolicy(s,c)
    const sessions=toSessions(e.attendance,policy.totalSessions)
    const {status}=evaluateSubject({...policy,sessions,componentScore:e.componentScore,examScore:e.examScore})
    const id=String(e.student)
    if(!result.has(id))result.set(id,[])
    result.get(id).push({period:periodKey(c.schoolYear,c.term),subject:s.code,
      participated:sessions.some(v=>v==='present'||v==='makeup'),passed:status===STATUS.PASSED})
  }
  return result
}
