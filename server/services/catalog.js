import Department from '../models/Department.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Major from '../models/Major.js'
import Room from '../models/Room.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import { httpError } from './errors.js'

// search: trường tìm kiếm. usedBy: nơi đang tham chiếu, còn dữ liệu thì không cho xóa
export const CATALOG = {
  majors: { model: Major, search: ['name'], usedBy: [[Subject, 'major'],[Subject,'majors'],[Department,'majors'], [StudentGroup, 'major']] },
  subjects: { model: Subject, search: ['code', 'name'], usedBy: [[CourseClass, 'subject']] },
  groups: { model: StudentGroup, search: ['code'], usedBy: [[Student, 'group']] },
  classes: { model: CourseClass, search: ['name'], usedBy: [[Enrollment, 'class']] },
  students: { model: Student, search: ['code', 'fullName'], usedBy: [[Enrollment, 'student']] },
  teachers: {
    model: Teacher,
    search: ['username', 'fullName'],
    usedBy: [[CourseClass, 'teacher'], [Enrollment, 'attendance.teacher']],
  },
  rooms: {
    model: Room,
    search: ['code'],
    usedBy: [[CourseClass, 'room'], [Enrollment, 'attendance.room']],
  },
}

export function getResource(name) {
  if (!Object.hasOwn(CATALOG, name)) throw httpError(404, 'Không có danh mục này')
  return CATALOG[name]
}

// Chỉ nhận các trường có trong schema
export function pickFields(model, body = {}) {
  const blocked = ['usedCodes','codeHistory','admission','attendancePolicy','user','moves','statusHistory','standing','resetBefore','leaveStart','importMeta', '_id', '__v', 'createdAt', 'updatedAt']
  return Object.fromEntries(
    Object.entries(body).filter(([key]) => model.schema.paths[key] && !blocked.includes(key)),
  )
}

export async function removeItem(name, id) {
  const { model, usedBy } = getResource(name)
  if(model===Student && await Student.exists({_id:id,'codeHistory.0':{$exists:true}}))throw httpError(409,'Cần giữ hồ sơ có lịch sử đổi mã')
  if(model===Teacher && await Teacher.exists({_id:id,user:{$exists:true}}))throw httpError(409,'Hồ sơ còn liên kết tài khoản')
  for (const [other, field] of usedBy) {
    if (await other.exists({ [field]: id })) throw httpError(409, 'Mục này còn dữ liệu, không thể xóa')
  }
  if (!(await model.findByIdAndDelete(id))) throw httpError(404, 'Không tìm thấy')
}
