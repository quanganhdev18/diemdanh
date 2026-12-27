// Quy tắc nghiệp vụ. Không phụ thuộc database để dễ kiểm thử.

// Chỉ dùng cho môn cũ chưa lưu giới hạn.
export function attendancePolicy(subject, course) {
  const {totalSessions,maxAbsences}=course?.attendancePolicy??subject
  return {totalSessions,maxAbsences:maxAbsences??({9:1,18:3}[totalSessions]),makeupLimit:1}
}

export function validPolicy({totalSessions,maxAbsences,makeupLimit}) {
  return Number.isSafeInteger(totalSessions) && totalSessions>0 &&
    [maxAbsences,makeupLimit].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=totalSessions)
}

export const STATUS={STUDYING:'Đang học',AT_RISK:'Có nguy cơ',FAILED:'Đã trượt điểm danh',PASSED:'Đạt điểm danh'}

export function evaluateSubject({totalSessions,maxAbsences,sessions=[]}){
  const policy=attendancePolicy({totalSessions,maxAbsences})
  if(!validPolicy(policy))throw new Error('Quy định điểm danh không hợp lệ')
  const recorded=sessions.slice(0,totalSessions).filter(Boolean)
  const makeups=recorded.filter(v=>v==='makeup').length
  const absences=recorded.filter(v=>v==='absent').length+Math.max(0,makeups-1)
  let trailingAbsences=0
  for(let i=recorded.length-1;i>=0&&recorded[i]==='absent';i--)trailingAbsences++
  const finished=recorded.length===totalSessions
  const failedByAttendance=absences>policy.maxAbsences
  const warning=trailingAbsences>=2||(absences>0&&absences===policy.maxAbsences)
  const status=failedByAttendance?STATUS.FAILED:finished?STATUS.PASSED:warning?STATUS.AT_RISK:STATUS.STUDYING
  return {...policy,status,absences,absencePercent:Math.round(absences*1000/policy.totalSessions)/10,makeups,finished,trailingAbsences,failedByAttendance}
}
