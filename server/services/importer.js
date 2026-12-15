import { cache, merge, finish } from './importPlan.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Room from '../models/Room.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import { findCourseClass } from '../rules/findCourseClass.js'
import { clean, headerKey, parseDate, parseScore, readTable } from '../rules/parse.js'
import { evaluateSubject, STATUS, attendancePolicy, validPolicy } from '../rules/status.js'
import { toSessions } from '../rules/toSessions.js'
import { httpError } from './errors.js'

const upper = (v) => clean(v).toUpperCase()
const lower = (v) => clean(v).toLowerCase()
const className = (v) => upper(v).replace(/\.(\d)$/, '.0$1')
const headers = {
  classes: ['tên lớp', 'mã môn', 'ngày bắt đầu', 'ngày kết thúc'],
  attendance: ['mã sinh viên', 'họ và tên', 'tên lớp', 'mã môn', 'ngày học', 'ca học', 'trạng thái'],
  scores: ['mã sinh viên', 'mã môn', 'lớp môn', 'điểm thành phần', 'điểm thi'],
}
export function detectImport(sheets) {
  const matches=[]
  for (const sheet of sheets) {
    const keys = (sheet.rows[0]??[]).map(headerKey)
    if (!sheet.rows.some((row,i)=>i>0 && row.some(cell=>clean(cell)))) continue
    for(const [type,columns] of Object.entries(headers)){
      if(columns.every(c=>keys.includes(c))){
        if(columns.some(c=>keys.indexOf(c)!==keys.lastIndexOf(c)))throw httpError(400,'Tệp có cột bắt buộc trùng tên')
        matches.push(type)
      }
    }
  }
  if(matches.length!==1) throw httpError(400,matches.length
    ? 'Tệp có nhiều bảng phù hợp. Mỗi lần chỉ nhập một bảng.'
    : 'Không nhận diện được mẫu lớp môn, điểm danh hoặc điểm số. Kiểm tra dòng tiêu đề.')
  return matches[0]
}
function inScope(course,options){
  return (!options.block || String(course.block)===String(options.block))
    && (!options.subjectId || String(course.subject)===options.subjectId)
    && (!options.classId || String(course._id)===options.classId)
}
function open(sheets, required, { schoolYear, term }) {
  if (!/^\d{4}-\d{4}$/.test(schoolYear ?? '') || !['Spring', 'Summer', 'Fall'].includes(term)) {
    throw httpError(400, 'Chọn năm học (theo kỳ) và học kỳ (Spring, Summer, Fall)')
  }
  const rows = readTable(sheets, required)
  if (!rows?.length) throw httpError(400, `File phải có dữ liệu và các cột: ${required.join(', ')}`)
  return rows
}

export async function importClasses(sheets, options) {
  const rows = open(sheets, headers.classes, options)
  const { schoolYear, term } = options
  options.labels = new Map()
  const subjects = await cache(Subject, (d) => d.code, options)
  const teachers = await cache(Teacher, (d) => d.username, options)
  const rooms = await cache(Room, (d) => d.code, options)
  const classes = await cache(CourseClass, (d) => [d.name, d.subject, d.schoolYear, d.term, d.block].join('|'), options)
  const seen = new Set()
  const report = []

  for (const { line, get } of rows) {
    const errors = []
    const name = className(get['tên lớp'])
    const code = upper(get['mã môn'])
    const startDate = parseDate(get['ngày bắt đầu'])
    const endDate = parseDate(get['ngày kết thúc'])
    const sourceBlock=clean(get['block'])
    const block=sourceBlock?Number(sourceBlock.replace(/^block\s*/i,'')):options.block||null
    if(sourceBlock&&![1,2].includes(block))errors.push('Block chỉ là 1 hoặc 2')
    if (!name || !code) errors.push('Thiếu tên lớp hoặc mã môn')
    if (!startDate || !endDate || startDate > endDate) errors.push('Ngày bắt đầu, kết thúc không hợp lệ')
    const key = [name, code, block].join('|')
    if (seen.has(key)) errors.push('Trùng lớp trong file')
    seen.add(key)
    const row = { line, block, className: name, subjectCode: code, errors, changes: [] }
    report.push(row)
    if (errors.length) continue

    const subject = subjects.get(code, { code })
    const policy={}
    for(const [key,label] of [['totalSessions','số buổi'],['maxAbsences','vắng tối đa'],['makeupLimit','bù tối đa']]){
      const value=clean(get[label])
      if(value!=='')policy[key]=Number(value)
    }
    if(subject.isNew && !subject.totalSessions){
      if(!validPolicy(policy))errors.push('Môn mới cần đủ Số buổi, Vắng tối đa, Bù tối đa hợp lệ. Có thể tạo môn trước khi nhập.')
      else merge(subject,policy,options,row)
    }else if(Object.keys(policy).some(key=>policy[key]!==attendancePolicy(subject)[key])){
      errors.push('Quy định khác môn đã có. Hãy sửa trong danh mục Môn trước khi nhập.')
    }
    if(!block){
      const same=[...classes.map.values()].filter(c=>c.name===name&&String(c.subject)===String(subject._id)&&c.schoolYear===schoolYear&&c.term===term)
      if(same.some(c=>c.block))errors.push('Lớp đã có Block. Chọn Block để tránh tạo lớp trùng.')
      row.warning='Thiếu Block'
    }
    merge(subject, {name: clean(get['tên môn']), convertedCode: upper(get['mã chuyển đổi']) }, options, row)
    const username = lower(get['giảng viên'])
    const teacher = username ? teachers.get(username, { username }, false) : null
    const roomCode = upper(get['tên phòng'])
    const room = roomCode ? rooms.get(roomCode, { code: roomCode }, false) : null
    const item = classes.get([name, subject._id, schoolYear, term, block].join('|'), {
      name, subject: subject._id, schoolYear, term, block,
    })
    if (!inScope(item,options)) errors.push('Lớp, môn hoặc Block không khớp lựa chọn')
    row.created = item.isNew
    merge(item, {
      externalId: Number(get['id lớp']) || null,
      shift: Number(get['ca học']) || null,
      startDate,
      endDate,
      teacher: teacher?._id,
      room: room?._id,
      declaredSize: Number(get['số lượng sinh viên']) || null,
    }, options, row)
    if (teacher && teacher._id.equals(item.teacher)) teachers.touched.add(teacher)
    if (room && room._id.equals(item.room)) {
      rooms.touched.add(room)
      merge(room, { externalId: Number(get['id phòng']) || null, description: clean(get['mô tả phòng']) }, options, row)
    }
  }
  return finish(report, options, [subjects, teachers, rooms, classes])
}

// Quy ước trạng thái. File mẫu chỉ có 1 và 0, '2' = điểm danh bù là quy ước đề xuất
const STATUS_CODES = { 1: 'present', 0: 'absent', 2: 'makeup' }

export async function importAttendance(sheets, options) {
  const rows = open(sheets, headers.attendance, options)
  const { schoolYear, term } = options
  options.labels = new Map()
  const subjects = await cache(Subject, (d) => d.code, options)
  const teachers = await cache(Teacher, (d) => d.username, options)
  const rooms = await cache(Room, (d) => d.code, options)
  const groups = await cache(StudentGroup, (d) => d.code, options)
  const students = await cache(Student, (d) => d.code, options)
  const retired=new Set([...students.map.values()].flatMap(s=>s.codeHistory?.map(h=>h.from)??[]))
  const enrollments = await cache(Enrollment, (d) => `${d.student}|${d.class}`, options)
  const classes = (await CourseClass.find({ schoolYear, term }).session(options.session ?? null)).filter(c=>inScope(c,options))
  const teacherName = new Map([...teachers.map.values()].map((t) => [String(t._id), t.username]))
  const candidates = classes.map((doc) => ({
    id: doc._id, attendancePolicy:doc.attendancePolicy, block:doc.block, name: doc.name, subject: String(doc.subject), shift: doc.shift,
    startDate: doc.startDate, endDate: doc.endDate, teacherName: teacherName.get(String(doc.teacher)),
  }))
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
    const statusCode = clean(get['trạng thái'])
    const status = Object.hasOwn(STATUS_CODES, statusCode) ? STATUS_CODES[statusCode] : null
    const username = lower(get['giảng viên'])
    const row = { line, studentCode: code, subjectCode, errors, changes: [], date, shift }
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

    const courseCode = className(get['mã lớp môn'] || get['lớp môn'])
    const ofSubject = candidates.filter(c => c.subject === String(subject._id) && (!courseCode || courseCode===c.name))
    if(retired.has(code)){errors.push('Mã sinh viên cũ. Kiểm tra lịch sử đổi mã trước khi nhập.');continue}
    const known = students.map.get(code)
    // Ưu tiên lớp sinh viên đã được ghi danh
    const enrolled = ofSubject.filter(
      (c) => known && enrollments.map.has(`${known._id}|${c.id}`) && c.startDate <= date && date <= c.endDate,
    )
    const explicit = options.classId && ofSubject.find(c=>String(c.id)===options.classId &&
      (!c.startDate || c.startDate<=date) && (!c.endDate || date<=c.endDate))
    const target = explicit || (enrolled.length === 1 ? enrolled[0] : findCourseClass(ofSubject, { date, shift, teacher: username }))
    if (!target) {
      errors.push('Không xác định được lớp môn theo ngày, ca, giảng viên')
      continue
    }

    if(options.classId && ((target.shift && target.shift!==shift)||(username && target.teacherName && username!==target.teacherName))){
      errors.push('Ca hoặc giảng viên khác lớp đã chọn')
      continue
    }
    row.block=target.block
    row.className = target.name
    const key = [code, target.id, date.toISOString(), shift].join('|')
    if (seen.has(key)) {
      errors.push(`Trùng buổi điểm danh với dòng ${seen.get(key).line}`)
      seen.get(key).errors.push(`Trùng buổi điểm danh với dòng ${line}`)
      continue
    }
    seen.set(key, row)

    const group = groups.get(groupCode, { code: groupCode }, false)
    if(!group.major){
      const matches=(options.majors??[]).filter(m=>m.classPrefixes?.some(prefix=>prefix&&groupCode.startsWith(prefix)))
      if(matches.length===1)group.major=matches[0]._id
      else row.warning='Chưa xác định được chuyên ngành của lớp'
    }
    if(known?.group && String(known.group)!==String(group._id)){
      errors.push('Lớp sinh viên khác hồ sơ. Kiểm tra lịch sử chuyển lớp trước khi nhập.')
      continue
    }
    const student = students.get(code, { code, fullName, group: group._id })
    merge(student, { fullName, loginCode: lower(get['mã đăng nhập']), group: group._id }, options, row)
    const teacher = username ? teachers.get(username, { username }, false) : null
    const roomCode = upper(get['tên phòng'])
    const room = roomCode ? rooms.get(roomCode, { code: roomCode }, false) : null

    const enrollment = enrollments.get(`${student._id}|${target.id}`, { student: student._id, class: target.id })
    const note = clean(get['ghi chú'])
    const lessonNote = clean(get['ghi chú buổi học'])
    let record = enrollment.attendance.find((a) => a.date.getTime() === date.getTime() && a.shift === shift)
    row.created = !record
    if (!record) {
      enrollment.attendance.push({ date, shift })
      record = enrollment.attendance.at(-1)
    }
    const prefix = 'session_' + date.getTime() + '_' + shift + '_'
    merge(enrollment, { status, teacher: teacher?._id, room: room?._id, note, lessonNote }, options, row, record, prefix)
    if (group._id.equals(student.group)) groups.touched.add(group)
    if (teacher && teacher._id.equals(record.teacher)) teachers.touched.add(teacher)
    if (room && room._id.equals(record.room)) {
      rooms.touched.add(room)
      merge(room, { area: clean(get['khu vực']) }, options, row)
    }
    if (!touched.has(enrollment)) touched.set(enrollment, { subject:attendancePolicy(subject,target), rows: [] })
    touched.get(enrollment).rows.push(row)
  }

  // Kiểm tra giới hạn sau khi gộp với dữ liệu cũ
  for (const [enrollment, { subject, rows: changed }] of touched) {
    const { makeupLimit } = subject
    const makeups = enrollment.attendance.filter((a) => a.status === 'makeup').length
    const problems = []
    if (enrollment.attendance.length > subject.totalSessions) problems.push(`Vượt quá ${subject.totalSessions} buổi`)
    if (makeups > makeupLimit) problems.push(`Vượt quá ${makeupLimit} lần điểm danh bù`)
    for (const row of changed) row.errors.push(...problems)
  }
  return finish(report, options, [teachers, rooms, groups, students, enrollments])
}

export async function importScores(sheets, options) {
  const rows = open(sheets, headers.scores, options)
  const { schoolYear, term } = options
  options.labels = new Map()
  const subjects = await cache(Subject, (d) => d.code, options)
  const students = await cache(Student, (d) => d.code, options)
  const retired=new Set([...students.map.values()].flatMap(s=>s.codeHistory?.map(h=>h.from)??[]))
  const enrollments = await cache(Enrollment, (d) => `${d.student}|${d.class}`, options)
  const classes = (await CourseClass.find({ schoolYear, term }).session(options.session ?? null)).filter(c=>inScope(c,options))
  const seen = new Set()
  const report = []

  for (const { line, get } of rows) {
    const errors = []
    const code = upper(get['mã sinh viên'])
    const subjectCode = upper(get['mã môn'])
    const name = className(get['lớp môn'])
    const componentScore = parseScore(get['điểm thành phần'])
    const examScore = parseScore(get['điểm thi'])
    const row = { line, studentCode: code, className: name, subjectCode, errors, changes: [] }
    report.push(row)

    if (Number.isNaN(componentScore) || Number.isNaN(examScore)) errors.push('Điểm ngoài 0–10')
    const subject = subjects.map.get(subjectCode)
    if(retired.has(code)){errors.push('Mã sinh viên cũ. Kiểm tra lịch sử đổi mã trước khi nhập.');continue}
    const student = students.map.get(code)
    const matches = classes.filter((c) => c.name === name && String(c.subject) === String(subject?._id))
    const choices = student ? matches.map(c=>enrollments.map.get([student._id,c._id].join('|'))).filter(Boolean) : []
    if(choices.length>1) errors.push('Có nhiều lớp trùng tên. Chọn Block và lớp cụ thể.')
    const enrollment=choices[0]
    row.block=matches.find(c=>String(c._id)===String(enrollment?.class))?.block
    if (!enrollment) errors.push('Sinh viên chưa có trong lớp môn này')
    else if (seen.has(enrollment)) errors.push('Trùng sinh viên trong file')
    if (errors.length) continue
    seen.add(enrollment)
    enrollments.get(`${enrollment.student}|${enrollment.class}`)

    const hadExam = enrollment.examScore
    merge(enrollment, { componentScore, examScore }, options, row)
    if (examScore !== null && enrollment.examScore !== hadExam) {
      const policy=attendancePolicy(subject,matches.find(c=>String(c._id)===String(enrollment.class)))
      const result = evaluateSubject({
        ...policy,
        sessions: toSessions(enrollment.attendance, policy.totalSessions),
        componentScore: enrollment.componentScore,
      })
      if (result.status === STATUS.BANNED) errors.push('Sinh viên bị cấm thi')
    }
  }
  return finish(report, options, [enrollments])
}
