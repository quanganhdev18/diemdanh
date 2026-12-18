import { cache, merge, finish } from './importPlan.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Student from '../models/Student.js'
import Subject from '../models/Subject.js'
import Teacher from '../models/Teacher.js'
import { findCourseClass } from '../rules/findCourseClass.js'
import { clean, headerKey, parseDate, readTable } from '../rules/parse.js'
import { attendancePolicy, validPolicy } from '../rules/status.js'
import { httpError } from './errors.js'

const upper = (v) => clean(v).toUpperCase()
const lower = (v) => clean(v).toLowerCase()
const className = (v) => upper(v).replace(/\.(\d)$/, '.0$1')
// undefined: không có cột. null: có cột nhưng ô trống.
function optional(get, column, convert = clean) {
  if (!Object.hasOwn(get, column)) return undefined
  return clean(get[column]) ? convert(get[column]) : null
}
function optionalNumber(get, column, errors) {
  const value = optional(get, column, Number)
  if (value != null && !Number.isFinite(value)) errors.push('Không hợp lệ: ' + column)
  return value
}
const headers = {
  classes: ['tên lớp', 'mã môn', 'ngày bắt đầu', 'ngày kết thúc'],
  attendance: ['mã sinh viên', 'họ và tên', 'tên lớp', 'mã môn', 'ngày học', 'ca học', 'trạng thái'],
}
function normalize(sheets){
  return sheets.map(sheet=>{
    const [head=[],...rows]=sheet.rows
    if(head.map(headerKey).includes('tên lớp'))return sheet
    return {...sheet,rows:[head.map(c=>headerKey(c)==='mã lớp'?'Tên lớp':c),...rows]}
  })
}
export function detectImport(sheets) {
  const matches=[]
  for (const sheet of normalize(sheets)) {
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
    : 'Không nhận diện được mẫu mã lớp hoặc điểm danh. Kiểm tra dòng tiêu đề.')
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
  const rows = readTable(normalize(sheets), required)
  if (!rows?.length) throw httpError(400, `File phải có dữ liệu và các cột: ${required.join(', ')}`)
  return rows
}

// Resolve spreadsheet aliases once per file. Never guess a domain or create a teacher.
async function teacherLookup(options) {
  const records = await Teacher.collection.find({}, {
    session: options.session, projection: { email: 1 },
  }).toArray()
  const addresses = new Map()
  const prefixes = new Map()
  for (const teacher of records) {
    const email = lower(teacher.email)
    if (!/^[^@\s]+@(?:fe|fpt)\.edu\.vn$/.test(email)) continue
    const prefix = email.split('@')[0]
    addresses.set(email, teacher)
    prefixes.set(prefix, prefixes.has(prefix) ? null : teacher)
    options.labels.set(String(teacher._id), email)
  }
  return (value, errors) => {
    const key = lower(value)
    if (!key) return null
    const teacher = key.includes('@') ? addresses.get(key) : prefixes.get(key)
    if (teacher === null) errors.push('Trùng tiền tố email giảng viên. Hãy nhập email đầy đủ.')
    else if (!teacher) errors.push('Không tìm thấy giảng viên. Kiểm tra tiền tố email hoặc nhập email đầy đủ.')
    return teacher
  }
}

export async function importClasses(sheets, options) {
  const rows = open(sheets, headers.classes, options)
  const { schoolYear, term } = options
  options.labels = new Map()
  const subjects = await cache(Subject, (d) => d.code, options)
  const findTeacher = await teacherLookup(options)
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
    if (!code || !name.startsWith(code+'.') || !/^\d{2}$/.test(name.slice(code.length+1))) errors.push('Mã lớp phải khớp mã môn, ví dụ COM1031.01')
    if (!startDate || !endDate || startDate > endDate) errors.push('Ngày bắt đầu, kết thúc không hợp lệ')
    const key = [name, code, block].join('|')
    if (seen.has(key)) errors.push('Trùng lớp trong file')
    seen.add(key)
    const row = { line, block, className: name, subjectCode: code, errors, changes: [] }
    report.push(row)
    if (errors.length) continue

    const subject = subjects.get(code, { code })
    const policy={makeupLimit:1}
    for(const [key,label] of [['totalSessions','số buổi'],['maxAbsences','vắng tối đa']]){
      const value=clean(get[label])
      if(value!=='')policy[key]=Number(value)
    }
    if(subject.isNew && !subject.totalSessions){
      if(!validPolicy(policy))errors.push('Môn mới cần đủ Số buổi, Vắng tối đa hợp lệ. Có thể tạo môn trước khi nhập.')
      else merge(subject,policy,options,row)
    }else if(Object.keys(policy).some(key=>policy[key]!==attendancePolicy(subject)[key])){
      errors.push('Quy định khác môn đã có. Hãy sửa trong danh mục Môn trước khi nhập.')
    }
    if(!block){
      const same=[...classes.map.values()].filter(c=>c.name===name&&String(c.subject)===String(subject._id)&&c.schoolYear===schoolYear&&c.term===term)
      if(same.some(c=>c.block))errors.push('Lớp đã có Block. Chọn Block để tránh tạo lớp trùng.')
      row.warning='Thiếu Block'
    }
    merge(subject, {name: optional(get,'tên môn'), convertedCode: optional(get,'mã chuyển đổi',upper) }, options, row)
    const teacher = findTeacher(get['giảng viên'], errors)
    if (errors.length) continue
    const item = classes.get([name, subject._id, schoolYear, term, block].join('|'), {
      name, subject: subject._id, schoolYear, term, block,
    })
    if (!inScope(item,options)) errors.push('Lớp, môn hoặc Block không khớp lựa chọn')
    row.created = item.isNew
    merge(item, {
      externalId: optionalNumber(get,'id lớp',errors),
      shift: optionalNumber(get,'ca học',errors),
      startDate,
      endDate,
      teacher: optional(get,'giảng viên',()=>teacher?._id),
      declaredSize: optionalNumber(get,'số lượng sinh viên',errors),
    }, options, row)

  }
  return finish(report, options, [subjects, classes])
}

// Quy ước trạng thái. File mẫu chỉ có 1 và 0, '2' = điểm danh bù là quy ước đề xuất
const STATUS_CODES = { 1: 'present', 0: 'absent', 2: 'makeup' }

export async function importAttendance(sheets, options) {
  const rows = open(sheets, headers.attendance, options)
  const { schoolYear, term } = options
  options.labels = new Map()
  const subjects = await cache(Subject, (d) => d.code, options)
  const findTeacher = await teacherLookup(options)
  const students = await cache(Student, (d) => d.code, options)
  const retired=new Set([...students.map.values()].flatMap(s=>s.usedCodes?.filter(code=>code!==s.code)??[]))
  const enrollments = await cache(Enrollment, (d) => `${d.student}|${d.class}`, options)
  const classes = (await CourseClass.find({ schoolYear, term }).session(options.session ?? null)).filter(c=>inScope(c,options))
  const candidates = classes.map((doc) => ({
    id: doc._id, interCampus:doc.interCampus, attendancePolicy:doc.attendancePolicy, block:doc.block, name: doc.name, subject: String(doc.subject), shift: doc.shift,
    startDate: doc.startDate, endDate: doc.endDate, teacherId: doc.teacher && String(doc.teacher),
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
    const teacher = findTeacher(get['giảng viên'], errors)
    const teacherId = teacher && String(teacher._id)
    const row = { line, studentCode: code, subjectCode, errors, changes: [], date, shift }
    report.push(row)

    if (!/^[A-Z]{2}\d{5}$/.test(code)) errors.push('Sai định dạng mã SV')
    if (!fullName) errors.push('Thiếu họ tên')
    const legacy=/^[A-Z]{2}\d{5}$/.test(groupCode)
    if (!date) errors.push('Ngày học không hợp lệ')
    if (!Number.isInteger(shift) || shift < 1) errors.push('Ca học không hợp lệ')
    if (!status) errors.push('Trạng thái chỉ là 1 (có mặt), 0 (vắng) hoặc 2 (bù)')
    const subject = subjects.get(subjectCode)
    if (!subject) errors.push('Mã môn chưa có, hãy import danh sách lớp môn trước')
    if (errors.length) continue

    const courseCode = className(get['mã lớp môn'] || get['lớp môn'] || get['mã lớp'] || (!legacy?groupCode:''))
    const ofSubject = candidates.filter(c => c.subject === String(subject._id) && (!courseCode || courseCode===c.name))
    if(retired.has(code)){errors.push('Mã sinh viên cũ. Hãy dùng mã hiện tại.');continue}
    const known = students.map.get(code)
    // Ưu tiên lớp sinh viên đã được ghi danh
    const enrolled = ofSubject.filter(
      (c) => known && enrollments.map.has(`${known._id}|${c.id}`) && c.startDate <= date && date <= c.endDate,
    )
    const explicit = (options.classId||courseCode&&ofSubject.length===1) && ofSubject.find(c=>(!options.classId||String(c.id)===options.classId) &&
      (!c.startDate || c.startDate<=date) && (!c.endDate || date<=c.endDate))
    const target = explicit || (enrolled.length === 1 ? enrolled[0] : findCourseClass(ofSubject, { date, shift, teacherId }))
    if (!target) {
      errors.push('Không xác định được lớp môn theo ngày, ca, giảng viên')
      continue
    }

    // Giảng viên dạy thay chỉ được ghi vào buổi học, không đổi phân công lớp.
    if ((options.classId || courseCode) && target.shift && target.shift !== shift){
      errors.push('Ca học khác lớp đã chọn')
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

    if(!target.interCampus&&!code.startsWith('PA')){errors.push('Mã sinh viên ngoài cơ sở');continue}
    const majorName=lower(get['chuyên ngành'])
    const matches=(options.majors??[]).filter(m=>majorName?lower(m.name)===majorName:
      legacy&&m.classPrefixes?.some(prefix=>prefix&&groupCode.startsWith(prefix)))
    const major=majorName ? matches[0]?._id : Object.hasOwn(get,'chuyên ngành') ? null :
      known ? known.major : matches.length===1 ? matches[0]._id : null
    const cohort=Object.hasOwn(get,'khóa') ? upper(get['khóa']) : known ? known.cohort : legacy ? 'K'+groupCode.slice(2,4) : ''
    if((majorName && matches.length!==1) || (cohort && !/^K\d{2,4}$/.test(cohort)) ||
       (!known && (!cohort || (!legacy&&!major)))){
      errors.push('Kiểm tra chuyên ngành và khóa sinh viên');continue
    }
    if((!known||String(major)!==String(known.major))&&major&&subject.majors?.length&&!subject.majors.some(id=>String(id)===String(major))){
      errors.push('Chuyên ngành chưa được liên kết với mã môn');continue
    }
    if(!major)row.warning='Chưa xác định được chuyên ngành'
    const student=students.get(code,{code,fullName,major,cohort})
    merge(student,{fullName,loginCode:optional(get,'mã đăng nhập',lower),
      major:optional(get,'chuyên ngành',()=>major),cohort:optional(get,'khóa',upper)},options,row)

    const enrollment = enrollments.get(`${student._id}|${target.id}`, { student: student._id, class: target.id })
    const note = optional(get,'ghi chú')
    const lessonNote = optional(get,'ghi chú buổi học')
    let record = enrollment.attendance.find((a) => a.date.getTime() === date.getTime() && a.shift === shift)
    if (record?.adjusted) record.adjusted = undefined
    if (record && record.status !== status) record.absenceReason = undefined
    if(status==='makeup'&&record?.status!=='makeup'){errors.push('Giảng viên dạy lớp phải xác nhận điểm danh bù');continue}
    row.created = !record
    if (!record) {
      enrollment.attendance.push({ date, shift })
      record = enrollment.attendance.at(-1)
    }
    const prefix = 'session_' + date.getTime() + '_' + shift + '_'
    merge(enrollment, { status, teacher: optional(get,'giảng viên',()=>teacher?._id), note, lessonNote }, options, row, record, prefix)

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
  return finish(report, options, [students, enrollments])
}
