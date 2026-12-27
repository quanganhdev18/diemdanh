import {periodLabel} from './period.js'
import { attendancePolicy, evaluateSubject, STATUS } from './status.js'
import { toSessions } from './toSessions.js'

export function buildRows({ enrollments, students, classes, subjects, majors, groups }) {
  const index = (list) => new Map(list.map((d) => [String(d._id), d]))
  const [s, c, sub, maj, g] = [students, classes, subjects, majors, groups].map(index)

  const rows = enrollments.map((e) => {
    const student = s.get(String(e.student))
    const courseClass = c.get(String(e.class))
    const group=g.get(String(student.group))
    const subject = sub.get(String(courseClass.subject))
    const policy=attendancePolicy(subject,courseClass)
    const sessions=toSessions(e.attendance,policy.totalSessions)
    const result = evaluateSubject({
      ...policy,sessions,
    })
    const details=[...e.attendance].sort((a,b)=>a.date-b.date||a.shift-b.shift)
      .map(({date,shift,status,absenceReason})=>({date,shift,status,absenceReason}))
    return {
      ...result,
      subjectWarning: WARNING_TYPES.risk(result) || WARNING_TYPES.failed(result),
      sessions,
      studentId: String(student._id),
      studentCode: student.code,
      fullName: student.fullName,
      enrollmentId:String(e._id),details,corrections:e.corrections??[],cohort:student.cohort||group?.cohort||group?.code?.slice(2,4)&&'K'+group.code.slice(2,4)||'',
      classId: String(courseClass._id),
      className: courseClass.name,
      period:courseClass.schoolYear?periodLabel(courseClass.schoolYear,courseClass.term):'',
      block: courseClass.block,
      subjectId: String(subject._id),
      subjectCode: subject.code,
      totalSessions: policy.totalSessions,
      majorId: String(student.major ?? group?.major ?? subject.major ?? ''),
      majorName: maj.get(String(student.major ?? group?.major ?? subject.major))?.name ?? 'Chưa xác định chuyên ngành',
    }
  })
  return rows
}

export function filterRows(rows, query) {
  const keys = ['majorId', 'subjectId', 'classId', 'cohort', 'studentId']
  return rows.filter((r) => keys.every((k) => !query[k] || r[k] === query[k]) && (!query.block || String(r.block)===String(query.block)))
}

const isFailed=r=>r.status===STATUS.FAILED
export const WARNING_TYPES={
  risk:r=>r.status===STATUS.AT_RISK,
  failed:r=>isFailed(r)
}
export function reasonOf(r){
  if(!r.failedByAttendance&&r.trailingAbsences>=2)return 'Vắng liên tiếp '+r.trailingAbsences+' buổi'
  if(r.failedByAttendance)return 'Vắng '+r.absences+'/'+r.maxAbsences
  return 'Vắng '+r.absences+' buổi, tối đa '+r.maxAbsences
}
export function summarize(rows){
  const people=list=>new Set(list.map(r=>r.studentId)).size
  const counts=list=>({atRisk:people(list.filter(WARNING_TYPES.risk)),failed:people(list.filter(isFailed))})
  return {students:people(rows),classes:new Set(rows.map(r=>r.classId)).size,...counts(rows),
    byMajor:[...Map.groupBy(rows,r=>r.majorName)].map(([major,list])=>({major,...counts(list)}))}
}
