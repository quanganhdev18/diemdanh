import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findCourseClass } from './findCourseClass.js'

const make = (name, start, end, shift, teacherName) => ({
  name, startDate: new Date(start), endDate: new Date(end), shift, teacherName,
})
const block1 = make('COM109.01', '2026-09-15', '2026-10-22', 2, 'a')
const block2 = make('COM109.03', '2026-11-02', '2026-12-09', 2, 'a')

test('tìm đúng lớp theo khoảng ngày', () => {
  const row = { date: new Date('2026-11-10'), shift: 2, teacher: 'a' }
  assert.equal(findCourseClass([block1, block2], row), block2)
})

test('không xác định được thì trả null', () => {
  const twin = { ...block2, name: 'COM109.04' }
  const row = { date: new Date('2026-11-10'), shift: 2, teacher: 'a' }
  assert.equal(findCourseClass([block2, twin], row), null)
})
