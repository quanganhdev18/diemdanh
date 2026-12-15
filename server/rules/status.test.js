import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateSubject, isDropoutRisk, STATUS } from './status.js'

// 'P' có mặt, 'A' vắng, 'M' bù, '-' chưa học
const map = { P: 'present', A: 'absent', M: 'makeup', '-': null }
const run = (pattern, scores = {}) =>
  evaluateSubject({
    totalSessions: pattern.length,
    sessions: [...pattern].map((c) => map[c]),
    ...scores,
  })

test('môn 3 tuần: vắng 1 là nguy cơ, vắng 2 là cấm thi', () => {
  assert.equal(run('A--------').status, STATUS.AT_RISK)
  assert.equal(run('AA-------').status, STATUS.BANNED)
})

test('môn 6 tuần: vắng 3 còn được học, vắng 4 là cấm thi', () => {
  assert.equal(run('APAPAP------------').status, STATUS.AT_RISK)
  assert.equal(run('APAPAPA-----------').status, STATUS.BANNED)
})

test('buổi bù không tính vắng, bù vượt giới hạn thì tính', () => {
  assert.equal(run('MPPPPPPPP').absences, 0)
  assert.equal(run('MMPPPPPPP').absences, 1)
})

test('nghỉ liên tiếp chỉ cảnh báo cấm thi', () => {
  assert.equal(run('PPPPPPPAA---------').status,STATUS.AT_RISK)
  assert.equal(isDropoutRisk([run('PPPPPPPAA---------')]), false)
})

test('đi học lại thì hết nguy cơ bỏ học', () => {
  assert.equal(isDropoutRisk([run('PPPPPPPAAP--------')]), false)
  assert.equal(isDropoutRisk([run('PPPPPPPAAPPPPPPPPP')]), false)
})

test('trượt điểm danh 2 môn trong kỳ: nguy cơ bỏ học', () => {
  const banned = run('AAPPPPPPP')
  assert.equal(isDropoutRisk([banned]), false)
  assert.equal(isDropoutRisk([banned, banned]), true)
})

test('môn đang học chưa xét điểm thành phần', () => {
  assert.equal(run('PPPPP----', { componentScore: 3 }).status, STATUS.STUDYING)
})

test('kết quả khi học xong', () => {
  const done = 'PPPPPPPPP'
  assert.equal(run(done).status, STATUS.NO_SCORE)
  assert.equal(run(done, { componentScore: 4.9 }).status, STATUS.BANNED)
  assert.equal(run(done, { componentScore: 5 }).status, STATUS.ELIGIBLE)
  assert.equal(run(done, { componentScore: 7, examScore: 4 }).status, STATUS.FAILED)
  const passed = run(done, { componentScore: 7.5, examScore: 8 })
  assert.equal(passed.status, STATUS.PASSED)
  assert.equal(passed.finalScore, 7.8)
})
