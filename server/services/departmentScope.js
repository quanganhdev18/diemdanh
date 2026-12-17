import Department from '../models/Department.js'
import Subject from '../models/Subject.js'
import CourseClass from '../models/CourseClass.js'
import StudentGroup from '../models/StudentGroup.js'
import Student from '../models/Student.js'
import Teacher from '../models/Teacher.js'
import Enrollment from '../models/Enrollment.js'
import {terms,isAllPeriods} from '../rules/period.js'

export async function departmentScope(user,query={},options=false) {
  if (!['department_head','lecturer'].includes(user.role)) return null
  const none={_id:{$in:[]}}
  const base={classes:none,subjects:none,students:none,groups:none,majors:none,teachers:none,rooms:none}
  if(user.access==='event')return base
  if(user.role==='department_head'){
    const departments=await Department.distinct('_id',{head:user._id})
    const majors=await Department.distinct('majors',{head:user._id})
    const groups=await StudentGroup.distinct('_id',{major:{$in:majors}})
    const subjects=await Subject.distinct('_id',{$or:[{department:{$in:departments}},
      {department:null,major:{$in:majors}}]})
    const classes=await CourseClass.distinct('_id',{subject:{$in:subjects}})
    const students={$or:[{major:{$in:[...majors]}},{major:null,group:{$in:groups}}]}
    if(options){
      const attendees=await Enrollment.distinct('student',{class:{$in:classes}})
      const moreGroups=await Student.distinct('group',{_id:{$in:attendees}})
      majors.push(...await Student.distinct('major',{_id:{$in:attendees}}))
      majors.push(...await StudentGroup.distinct('major',{_id:{$in:moreGroups}}))
      const own=await Student.distinct('_id',students)
      const extra=await Enrollment.distinct('class',{student:{$in:own}})
      classes.push(...extra)
      subjects.push(...await CourseClass.distinct('subject',{_id:{$in:extra}}))
    }
    return {...base,head:true,students,classes:{_id:{$in:classes}},subjects:{_id:{$in:subjects}},
      groups:{_id:{$in:groups}},majors:{_id:{$in:majors}}}
  }
  const ids=await Teacher.distinct('_id',{user:user._id})
  const filter={teacher:{$in:ids}}
  if(!options&&!isAllPeriods(query)){
    if(!terms.includes(query.term)||!/^\d{4}-\d{4}$/.test(query.schoolYear))return base
    Object.assign(filter,{term:query.term,schoolYear:String(query.schoolYear)})
  }
  const classes={_id:{$in:await CourseClass.distinct('_id',filter)}}
  const subjects={_id:{$in:await CourseClass.distinct('subject',classes)}}
  const students={_id:{$in:await Enrollment.distinct('student',{class:classes._id})}}
  const groups={_id:{$in:await Student.distinct('group',students)}}
  const majors={_id:{$in:[...await StudentGroup.distinct('major',groups),...await Student.distinct('major',students)]}}
  return {...base,classes,subjects,students,groups,majors}
}
