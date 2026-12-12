// One entry per student, even when several classes trigger the warning.
export function groupDropouts(rows = []) {
  const students = new Map()
  for (const row of rows) {
    if (!row.dropoutReason) continue
    if (!students.has(row.studentId)) {
      students.set(row.studentId, {
        id: row.studentId, name: row.fullName, code: row.studentCode, group: row.groupCode,
        reasons: new Set(), courses: new Map(),
      })
    }
    students.get(row.studentId).courses.set(row.classId, row.className)
    const reason = row.dropoutByStreak ? row.className + ' · ' + row.dropoutReason : row.dropoutReason
    students.get(row.studentId).reasons.add(reason)
  }
  return [...students.values()].sort((a,b) => a.code.localeCompare(b.code, 'vi'))
}

export function priorityFirst(rows = []) {
  return [...rows].sort((a,b) => Number(Boolean(b.dropout)) - Number(Boolean(a.dropout)))
}

export function orderNotices(rows = []) {
  return [...rows].sort((a,b) => Number(b.type === 'dropout_risk') - Number(a.type === 'dropout_risk'))
}
