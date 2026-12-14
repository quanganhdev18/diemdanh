import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Major from '../models/Major.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Subject from '../models/Subject.js'
import { buildRows, filterRows } from '../rules/report.js'
import { httpError } from './errors.js'

export async function semesterRows(query, scope) {
  const { schoolYear, term } = query
  if (!schoolYear || !term) throw httpError(400, 'Cần schoolYear và term')
  const classes = await CourseClass.find({ schoolYear: String(schoolYear), term: String(term), ...scope?.classes }).lean()
  const filter = { class: { $in: classes.map(c=>c._id) } }
  if (scope) filter.student = { $in: await Student.distinct('_id',scope.students) }
  const enrollments = await Enrollment.find(filter).lean()
  const [students, subjects, majors, groups] = await Promise.all([
    Student.find({ _id: { $in: enrollments.map((e) => e.student) } }).lean(),
    Subject.find(scope?.subjects ?? {}).lean(),
    Major.find(scope?.majors ?? {}).lean(),
    StudentGroup.find(scope?.groups ?? {}).lean(),
  ])
  return filterRows(buildRows({ enrollments, students, classes, subjects, majors, groups }), query)
}
