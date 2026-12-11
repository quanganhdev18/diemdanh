import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toSessions } from './toSessions.js'

test('xếp theo ngày và ca, buổi chưa học là null', () => {
  const attendance = [
    { date: new Date('2026-12-10'), shift: 1, status: 'absent' },
    { date: new Date('2026-12-08'), shift: 1, status: 'present' },
  ]
  const sessions = toSessions(attendance, 9)
  assert.deepEqual(sessions.slice(0, 3), ['present', 'absent', null])
  assert.equal(sessions.length, 9)
})
