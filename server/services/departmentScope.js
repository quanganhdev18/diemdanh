import Department from '../models/Department.js'
import Subject from '../models/Subject.js'
import CourseClass from '../models/CourseClass.js'
import StudentGroup from '../models/StudentGroup.js'
import Student from '../models/Student.js'
import Teacher from '../models/Teacher.js'
import Enrollment from '../models/Enrollment.js'

export async function departmentScope(user) {
  if (!['department_head','lecturer'].includes(user.role)) return null
  const none = { _id: { $in: [] } }
  const teaching = user.role === 'lecturer'
  let majorIds, subjectIds, classIds
  if (teaching) {
    const ids = await Teacher.distinct('_id',{username:user.username})
    classIds = await CourseClass.distinct('_id',{teacher:{$in:ids}})
    subjectIds = await CourseClass.distinct('subject',{_id:{$in:classIds}})
    majorIds = await Subject.distinct('major',{_id:{$in:subjectIds}})
  } else {
    majorIds = await Department.distinct('majors',{head:user._id})
    subjectIds = await Subject.distinct('_id',{major:{$in:majorIds}})
    classIds = await CourseClass.distinct('_id',{subject:{$in:subjectIds}})
  }
  const classes = {_id:{$in:classIds}}
  const enrolled = await Enrollment.distinct('student',{class:classes._id})
  const groups = teaching
    ? await Student.distinct('group',{_id:{$in:enrolled}})
    : await StudentGroup.distinct('_id',{major:{$in:majorIds}})
  return {
    majors:{_id:{$in:majorIds}}, subjects:{_id:{$in:subjectIds}}, classes,
    groups:{_id:{$in:groups}}, teachers:none, rooms:none,
    students:teaching ? {_id:{$in:enrolled}} : {group:{$in:groups}},
  }
}
