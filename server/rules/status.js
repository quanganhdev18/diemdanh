// Quy tắc nghiệp vụ. Không phụ thuộc database để dễ kiểm thử.

export const SUBJECT_TYPES = {
  9: { maxAbsences: 1, makeupLimit: 1, riskFrom: 1 }, // môn 3 tuần
  18: { maxAbsences: 3, makeupLimit: 2, riskFrom: 2 }, // môn 6 tuần
}

export const STATUS = {
  STUDYING: 'Đang học',
  AT_RISK: 'Nguy cơ',
  BANNED: 'Cấm thi',
  NO_SCORE: 'Chưa có điểm',
  ELIGIBLE: 'Đủ điều kiện dự thi',
  PASSED: 'Đạt',
  FAILED: 'Trượt môn',
}

const isBlank = (v) => v === null || v === undefined

// sessions: mảng theo thứ tự buổi, mỗi phần tử là 'present' | 'absent' | 'makeup' | null (chưa học)
export function evaluateSubject({ totalSessions, sessions = [], componentScore = null, examScore = null }) {
  const type = SUBJECT_TYPES[totalSessions]
  if (!type) throw new Error(`Số buổi không hợp lệ: ${totalSessions}`)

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

  let status
  let finalScore = null

  if (failedByAttendance || failedByComponent) {
    status = STATUS.BANNED
  } else if (!finished) {
    status = absences >= type.riskFrom ? STATUS.AT_RISK : STATUS.STUDYING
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
    dropoutByStreak: status === STATUS.AT_RISK && trailingAbsences >= 2,
  }
}

// results: kết quả evaluateSubject của MỘT sinh viên trong MỘT học kỳ
export function isDropoutRisk(results) {
  return (
    results.some((r) => r.dropoutByStreak) ||
    results.filter((r) => r.failedByAttendance).length >= 2
  )
}
