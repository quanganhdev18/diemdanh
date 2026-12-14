import { evaluateSubject, STATUS } from './status.js'
import { toSessions } from './toSessions.js'

// enrollments phải là TOÀN BỘ ghi danh của một học kỳ, để xét nguy cơ bỏ học đúng
export function buildRows({ enrollments, students, classes, subjects, majors, groups }) {
  const index = (list) => new Map(list.map((d) => [String(d._id), d]))
  const [s, c, sub, maj, g] = [students, classes, subjects, majors, groups].map(index)

  const rows = enrollments.map((e) => {
    const student = s.get(String(e.student))
    const courseClass = c.get(String(e.class))
    const subject = sub.get(String(courseClass.subject))
    const result = evaluateSubject({
      totalSessions: subject.totalSessions,
      sessions: toSessions(e.attendance, subject.totalSessions),
      componentScore: e.componentScore,
      examScore: e.examScore,
    })
    const hasExam = result.status === STATUS.PASSED || result.status === STATUS.FAILED
    return {
      ...result,
      subjectWarning: WARNING_TYPES.risk(result) || WARNING_TYPES.failed(result),
      sessions: toSessions(e.attendance, subject.totalSessions),
      studentId: String(student._id),
      studentCode: student.code,
      fullName: student.fullName,
      groupId: String(student.group ?? ''),
      groupCode: g.get(String(student.group))?.code ?? '',
      classId: String(courseClass._id),
      className: courseClass.name,
      block: courseClass.block,
      subjectId: String(subject._id),
      subjectCode: subject.code,
      totalSessions: subject.totalSessions,
      majorId: String(subject.major ?? ''),
      majorName: maj.get(String(subject.major))?.name ?? 'Chưa phân ngành',
      componentScore: result.finished ? e.componentScore : null,
      examScore: hasExam ? e.examScore : null,
    }
  })

  const byStudent = Map.groupBy(rows, (r) => r.studentId)
  for (const list of byStudent.values()) {
    const byStreak = list.some((r) => r.dropoutByStreak)
    const failed = list.filter((r) => r.failedByAttendance)
    const dropout = byStreak || failed.length >= 2
    for (const r of list) {
      r.dropout = dropout
      r.dropoutReason = r.dropoutByStreak
        ? `Vắng liên tiếp ${r.trailingAbsences} buổi (${r.absences}/${r.totalSessions})`
        : failed.length >= 2 && r.failedByAttendance
          ? `Trượt điểm danh ${failed.length} môn: ${failed.map((f) => f.subjectCode).join(', ')}`
          : ''
    }
  }
  return rows
}

export function filterRows(rows, query) {
  const keys = ['majorId', 'subjectId', 'classId', 'groupId', 'studentId']
  return rows.filter((r) => keys.every((k) => !query[k] || r[k] === query[k]) && (!query.block || String(r.block)===String(query.block)))
}

const isFailed = (r) => r.status === STATUS.BANNED || r.status === STATUS.FAILED

export const WARNING_TYPES = {
  risk: (r) => r.status === STATUS.AT_RISK,
  failed: isFailed,
  dropout: (r) => r.dropoutReason !== '',
}

export function reasonOf(r, type) {
  if (type === 'dropout') return r.dropoutReason
  if (r.failedByAttendance) return `Vắng ${r.absences}/${r.totalSessions}`
  if (r.failedByComponent) return `Điểm thành phần ${r.componentScore}`
  if (r.status === STATUS.FAILED) return `Điểm thi ${r.examScore}`
  return `Vắng ${r.absences}/${r.totalSessions}`
}

export function summarize(rows) {
  const people = (list) => new Set(list.map((r) => r.studentId)).size
  const risk = rows.filter(WARNING_TYPES.risk)
  const failed = rows.filter(isFailed)
  return {
    students: people(rows),
    classes: new Set(rows.map((r) => r.classId)).size,
    atRisk: people(risk),
    failed: people(failed),
    dropout: people(rows.filter((r) => r.dropout)),
    byMajor: [...Map.groupBy(rows, (r) => r.majorName)].map(([major, list]) => ({
      major,
      atRisk: people(list.filter(WARNING_TYPES.risk)),
      failed: people(list.filter(isFailed)),
    })),
  }
}
