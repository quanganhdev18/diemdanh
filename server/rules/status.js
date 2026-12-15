// Quy tắc nghiệp vụ. Không phụ thuộc database để dễ kiểm thử.

// Chỉ dùng cho môn cũ chưa lưu giới hạn.
export function attendancePolicy(subject, course) {
  const {totalSessions, maxAbsences, makeupLimit} = course?.attendancePolicy ?? subject
  const legacy = {9:[1,1],18:[3,2]}[totalSessions]
  return {totalSessions, maxAbsences:maxAbsences ?? legacy?.[0], makeupLimit:makeupLimit ?? legacy?.[1]}
}

export function validPolicy({totalSessions,maxAbsences,makeupLimit}) {
  return Number.isSafeInteger(totalSessions) && totalSessions>0 &&
    [maxAbsences,makeupLimit].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=totalSessions)
}

export const STATUS = {
  STUDYING: 'Đang học',
  AT_RISK: 'Cảnh báo cấm thi',
  BANNED: 'Cấm thi',
  NO_SCORE: 'Chưa có điểm',
  ELIGIBLE: 'Đủ điều kiện dự thi',
  PASSED: 'Đạt',
  FAILED: 'Trượt môn',
}

const isBlank = (v) => v === null || v === undefined

// sessions: mảng theo thứ tự buổi, mỗi phần tử là 'present' | 'absent' | 'makeup' | null (chưa học)
export function evaluateSubject({ totalSessions, maxAbsences, makeupLimit, sessions = [], componentScore = null, examScore = null }) {
  const type = attendancePolicy({totalSessions,maxAbsences,makeupLimit})
  if (!validPolicy(type)) throw new Error(`Số buổi không hợp lệ: ${totalSessions}`)

  const recorded = sessions.slice(0, totalSessions).filter((s) => !isBlank(s))
  const makeups = recorded.filter((s) => s === 'makeup').length
  // Lượt bù vượt giới hạn vẫn tính là vắng
  const absences =
    recorded.filter((s) => s === 'absent').length + Math.max(0, makeups - type.makeupLimit)
  const finished = recorded.length === totalSessions

  // Số buổi vắng liên tiếp tính đến buổi gần nhất
  let trailingAbsences = 0
  for (let i = recorded.length - 1; i >= 0 && recorded[i] === 'absent'; i--) trailingAbsences++

  const failedByAttendance = absences > type.maxAbsences
  // Điểm thành phần chỉ được xét khi môn đã học xong
  const failedByComponent = finished && !isBlank(componentScore) && componentScore < 5

  const warning = trailingAbsences >= 2 || (absences > 0 && absences === type.maxAbsences)
  let status
  let finalScore = null

  if (failedByAttendance || failedByComponent) {
    status = STATUS.BANNED
  } else if (!finished) {
    status = warning ? STATUS.AT_RISK : STATUS.STUDYING
  } else if (isBlank(componentScore)) {
    status = STATUS.NO_SCORE
  } else if (isBlank(examScore)) {
    status = STATUS.ELIGIBLE
  } else {
    // 40% thành phần + 60% thi, làm tròn 1 chữ số
    finalScore = Math.round(componentScore * 4 + examScore * 6 + 1e-9) / 10
    status = examScore < 5 ? STATUS.FAILED : STATUS.PASSED
  }

  return {
    status,
    finalScore,
    absences,
    makeups,
    maxAbsences: type.maxAbsences,
    makeupLimit: type.makeupLimit,
    finished,
    trailingAbsences,
    failedByAttendance,
    failedByComponent,
    attendanceState: failedByAttendance?'Vượt ngưỡng':warning?'Cảnh báo cấm thi':'Bình thường',
  }
}

// results: kết quả evaluateSubject của MỘT sinh viên trong MỘT học kỳ
export function isDropoutRisk(results) {
  return (
    new Set(results.filter(r=>r.failedByAttendance).map((r,i)=>r.subjectId??i)).size >= 2
  )
}
