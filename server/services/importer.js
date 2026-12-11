import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Room from '../models/Room.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import { findCourseClass } from '../rules/findCourseClass.js'
import { clean, parseDate, parseScore, readTable } from '../rules/parse.js'
import { evaluateSubject, STATUS, SUBJECT_TYPES } from '../rules/status.js'
import { toSessions } from '../rules/toSessions.js'
import { httpError } from './errors.js'

const upper = (v) => clean(v).toUpperCase()
const lower = (v) => clean(v).toLowerCase()
const className = (v) => upper(v).replace(/\.(\d)$/, '.0$1')
const isEmpty = (v) => v === null || v === undefined || v === ''
const same = (a, b) => String(a instanceof Date ? a.getTime() : a) === String(b instanceof Date ? b.getTime() : b)

function open(sheets, required, { schoolYear, term }) {
  if (!/^\d{4}-\d{4}$/.test(schoolYear ?? '') || !['Spring', 'Summer', 'Fall'].includes(term)) {
    throw httpError(400, 'Chọn năm học (2026-2027) và học kỳ (Spring, Summer, Fall)')
  }
  const rows = readTable(sheets, required)
  if (!rows?.length) throw httpError(400, `File phải có dữ liệu và các cột: ${required.join(', ')}`)
  return rows
}

// Bổ sung ô trống (mặc định) hoặc ghi đè. Ô trống trong file không bao giờ xóa dữ liệu
function merge(doc, values, overwrite, count) {
  for (const [key, value] of Object.entries(values)) {
    if (isEmpty(value)) continue
    if (isEmpty(doc[key])) {
      doc[key] = value
      count.added++
    } else if (!same(doc[key], value) && overwrite) {
      doc[key] = value
      count.overwritten++
    } else count.kept++
  }
}

// Nạp dữ liệu hiện có, tạo mới khi chưa gặp. Chỉ ghi database khi commit
async function cache(model, keyOf) {
  const map = new Map((await model.find()).map((d) => [keyOf(d), d]))
  const touched = new Set()
  return {
    map,
    get(key, create) {
      let doc = map.get(key)
      if (!doc && create) map.set(key, (doc = new model(create)))
      if (doc) touched.add(doc)
      return doc
    },
    async save() {
      for (const doc of touched) if (doc.isNew || doc.isModified()) await doc.save()
    },
  }
}

async function finish(report, count, dryRun, caches) {
  const invalid = report.filter((r) => r.errors.length).length
  const commit = !dryRun && invalid === 0 // còn dòng lỗi thì không ghi gì
  if (commit) for (const c of caches) await c.save()
  return {
    committed: commit,
    summary: { total: report.length, valid: report.length - invalid, invalid, ...count },
    rows: report,
  }
}

const newCount = () => ({ added: 0, overwritten: 0, kept: 0 })

export async function importClasses(sheets, options) {
  const rows = open(sheets, ['tên lớp', 'mã môn', 'ngày bắt đầu', 'ngày kết thúc'], options)
  const { schoolYear, term, overwrite, dryRun = true } = options
  const subjects = await cache(Subject, (d) => d.code)
  const teachers = await cache(Teacher, (d) => d.username)
  const rooms = await cache(Room, (d) => d.code)
  const classes = await cache(CourseClass, (d) => [d.name, d.subject, d.schoolYear, d.term, d.block].join('|'))
  const count = newCount()
  const seen = new Set()
  const report = []

  for (const { line, get } of rows) {
    const errors = []
    const name = className(get['tên lớp'])
    const code = upper(get['mã môn'])
    const startDate = parseDate(get['ngày bắt đầu'])
    const endDate = parseDate(get['ngày kết thúc'])
    const block = Number(clean(get['block']).replace(/\D/g, '')) || null
    if (!name || !code) errors.push('Thiếu tên lớp hoặc mã môn')
    if (!startDate || !endDate || startDate > endDate) errors.push('Ngày bắt đầu, kết thúc không hợp lệ')
    if (block && ![1, 2].includes(block)) errors.push('Block chỉ là 1 hoặc 2')
    const key = [name, code, block].join('|')
    if (seen.has(key)) errors.push('Trùng lớp trong file')
    seen.add(key)
    report.push({ line, className: name, subjectCode: code, errors })
    if (errors.length) continue

    const subject = subjects.get(code, { code })
    merge(subject, { name: clean(get['tên môn']), convertedCode: upper(get['mã chuyển đổi']) }, overwrite, count)
    const username = lower(get['giảng viên'])
    const teacher = username ? teachers.get(username, { username }) : null
    const roomCode = upper(get['tên phòng'])
    const room = roomCode ? rooms.get(roomCode, { code: roomCode }) : null
    if (room) {
      merge(room, { externalId: Number(get['id phòng']) || null, description: clean(get['mô tả phòng']) }, overwrite, count)
    }
    const item = classes.get([name, subject._id, schoolYear, term, block].join('|'), {
      name, subject: subject._id, schoolYear, term, block,
    })
    merge(item, {
      externalId: Number(get['id lớp']) || null,
      shift: Number(get['ca học']) || null,
      startDate,
      endDate,
      teacher: teacher?._id,
      room: room?._id,
      declaredSize: Number(get['số lượng sinh viên']) || null,
    }, overwrite, count)
  }
  return finish(report, count, dryRun, [subjects, teachers, rooms, classes])
}

// Quy ước trạng thái. File mẫu chỉ có 1 và 0, '2' = điểm danh bù là quy ước đề xuất
const STATUS_CODES = { 1: 'present', 0: 'absent', 2: 'makeup' }

export async function importAttendance(sheets, options) {
  const rows = open(sheets, ['mã sinh viên', 'họ và tên', 'tên lớp', 'mã môn', 'ngày học', 'ca học', 'trạng thái'], options)
  const { schoolYear, term, overwrite, dryRun = true } = options
  const subjects = await cache(Subject, (d) => d.code)
  const teachers = await cache(Teacher, (d) => d.username)
  const rooms = await cache(Room, (d) => d.code)
  const groups = await cache(StudentGroup, (d) => d.code)
  const students = await cache(Student, (d) => d.code)
  const enrollments = await cache(Enrollment, (d) => `${d.student}|${d.class}`)
  const classes = await CourseClass.find({ schoolYear, term })
  const teacherName = new Map([...teachers.map.values()].map((t) => [String(t._id), t.username]))
  const candidates = classes.map((doc) => ({
    id: doc._id, subject: String(doc.subject), shift: doc.shift,
    startDate: doc.startDate, endDate: doc.endDate, teacherName: teacherName.get(String(doc.teacher)),
  }))
  const count = newCount()
  const seen = new Map()
  const touched = new Map() // enrollment -> các dòng làm nó thay đổi
  const report = []

  for (const { line, get } of rows) {
    const errors = []
    const code = upper(get['mã sinh viên'])
    const fullName = clean(get['họ và tên'])
    const groupCode = upper(get['tên lớp'])
    const subjectCode = upper(get['mã môn'])
    const date = parseDate(get['ngày học'])
    const shift = Number(get['ca học'])
    const status = STATUS_CODES[clean(get['trạng thái'])]
    const username = lower(get['giảng viên'])
    const row = { line, studentCode: code, subjectCode, errors }
    report.push(row)

    if (!/^PA\d{5}$/.test(code)) errors.push('Sai định dạng mã SV')
    if (!fullName) errors.push('Thiếu họ tên')
    if (!/^[A-Z]{2}\d{5}$/.test(groupCode)) errors.push('Sai định dạng lớp sinh viên')
    if (!date) errors.push('Ngày học không hợp lệ')
    if (!Number.isInteger(shift) || shift < 1) errors.push('Ca học không hợp lệ')
    if (!status) errors.push('Trạng thái chỉ là 1 (có mặt), 0 (vắng) hoặc 2 (bù)')
    const subject = subjects.get(subjectCode)
    if (!subject) errors.push('Mã môn chưa có, hãy import danh sách lớp môn trước')
    if (errors.length) continue

    const ofSubject = candidates.filter((c) => c.subject === String(subject._id))
    const known = students.map.get(code)
    // Ưu tiên lớp sinh viên đã được ghi danh
    const enrolled = ofSubject.filter(
      (c) => known && enrollments.map.has(`${known._id}|${c.id}`) && c.startDate <= date && date <= c.endDate,
    )
    const target = enrolled.length === 1 ? enrolled[0] : findCourseClass(ofSubject, { date, shift, teacher: username })
    if (!target) {
      errors.push('Không xác định được lớp môn theo ngày, ca, giảng viên')
      continue
    }

    const key = [code, target.id, date.toISOString(), shift].join('|')
    if (seen.has(key)) {
      errors.push(`Trùng buổi điểm danh với dòng ${seen.get(key).line}`)
      seen.get(key).errors.push(`Trùng buổi điểm danh với dòng ${line}`)
      continue
    }
    seen.set(key, row)

    const group = groups.get(groupCode, { code: groupCode })
    const student = students.get(code, { code, fullName, group: group._id })
    merge(student, { fullName, loginCode: lower(get['mã đăng nhập']), group: group._id }, overwrite, count)
    const teacher = username ? teachers.get(username, { username }) : null
    const roomCode = upper(get['tên phòng'])
    const room = roomCode ? rooms.get(roomCode, { code: roomCode }) : null
    if (room) merge(room, { area: clean(get['khu vực']) }, overwrite, count)

    const enrollment = enrollments.get(`${student._id}|${target.id}`, { student: student._id, class: target.id })
    const note = clean(get['ghi chú'])
    const lessonNote = clean(get['ghi chú buổi học'])
    const record = enrollment.attendance.find((a) => a.date.getTime() === date.getTime() && a.shift === shift)
    if (!record) {
      enrollment.attendance.push({ date, shift, status, teacher: teacher?._id, room: room?._id, note, lessonNote })
      count.added++
    } else {
      // Ngoại lệ của chế độ bổ sung: Vắng được đổi thành Bù
      if (record.status === 'absent' && status === 'makeup') {
        record.status = status
        count.overwritten++
      } else merge(record, { status }, overwrite, count)
      merge(record, { teacher: teacher?._id, room: room?._id, note, lessonNote }, overwrite, count)
    }
    if (!touched.has(enrollment)) touched.set(enrollment, { subject, rows: [] })
    touched.get(enrollment).rows.push(row)
  }

  // Kiểm tra giới hạn sau khi gộp với dữ liệu cũ
  for (const [enrollment, { subject, rows: changed }] of touched) {
    const { makeupLimit } = SUBJECT_TYPES[subject.totalSessions]
    const makeups = enrollment.attendance.filter((a) => a.status === 'makeup').length
    const problems = []
    if (enrollment.attendance.length > subject.totalSessions) problems.push(`Vượt quá ${subject.totalSessions} buổi`)
    if (makeups > makeupLimit) problems.push(`Vượt quá ${makeupLimit} lần điểm danh bù`)
    for (const row of changed) row.errors.push(...problems)
  }
  return finish(report, count, dryRun, [teachers, rooms, groups, students, enrollments])
}

export async function importScores(sheets, options) {
  const rows = open(sheets, ['mã sinh viên', 'mã môn', 'lớp môn', 'điểm thành phần', 'điểm thi'], options)
  const { schoolYear, term, overwrite, dryRun = true } = options
  const subjects = await cache(Subject, (d) => d.code)
  const students = await cache(Student, (d) => d.code)
  const enrollments = await cache(Enrollment, (d) => `${d.student}|${d.class}`)
  const classes = await CourseClass.find({ schoolYear, term })
  const count = newCount()
  const seen = new Set()
  const report = []

  for (const { line, get } of rows) {
    const errors = []
    const code = upper(get['mã sinh viên'])
    const subjectCode = upper(get['mã môn'])
    const name = className(get['lớp môn'])
    const componentScore = parseScore(get['điểm thành phần'])
    const examScore = parseScore(get['điểm thi'])
    report.push({ line, studentCode: code, subjectCode, errors })

    if (Number.isNaN(componentScore) || Number.isNaN(examScore)) errors.push('Điểm ngoài 0–10')
    const subject = subjects.map.get(subjectCode)
    const student = students.map.get(code)
    const matches = classes.filter((c) => c.name === name && String(c.subject) === String(subject?._id))
    const enrollment = student && matches.map((c) => enrollments.map.get(`${student._id}|${c._id}`)).find(Boolean)
    if (!enrollment) errors.push('Sinh viên chưa có trong lớp môn này')
    else if (seen.has(enrollment)) errors.push('Trùng sinh viên trong file')
    if (errors.length) continue
    seen.add(enrollment)
    enrollments.get(`${enrollment.student}|${enrollment.class}`)

    const hadExam = enrollment.examScore
    merge(enrollment, { componentScore, examScore }, overwrite, count)
    if (examScore !== null && enrollment.examScore !== hadExam) {
      const result = evaluateSubject({
        totalSessions: subject.totalSessions,
        sessions: toSessions(enrollment.attendance, subject.totalSessions),
        componentScore: enrollment.componentScore,
      })
      if (result.status === STATUS.BANNED) errors.push('Sinh viên bị cấm thi')
    }
  }
  return finish(report, count, dryRun, [enrollments])
}
