import Department from '../models/Department.js'
import Subject from '../models/Subject.js'
import CourseClass from '../models/CourseClass.js'
import StudentGroup from '../models/StudentGroup.js'
import Enrollment from '../models/Enrollment.js'

export async function departmentScope(user) {
  if (user.role !== 'department_head') return null
  const majors = await Department.distinct('majors', { head: user._id })
  const major = { $in: majors }
  const [subjects, groups] = await Promise.all([
    Subject.distinct('_id', { major }), StudentGroup.distinct('_id', { major }),
  ])
  const subject = { $in: subjects }
  const classes = await CourseClass.distinct('_id', { subject })
  const course = { $in: classes }
  const students = await Enrollment.distinct('student', { class: course })
  const none = { _id: { $in: [] } }
  return {
    majors: { _id: major }, subjects: { major }, groups: { major },
    classes: { subject }, students: { $or: [{ group: { $in: groups } }, { _id: { $in: students } }] },
    teachers: none, rooms: none, notifications: { class: course },
  }
}
