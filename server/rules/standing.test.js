import test from 'node:test'
import assert from 'node:assert/strict'
import {currentPeriod,standingUpdate,withStanding} from './standing.js'
import {periodKey,periodLabel} from './period.js'
import {attempts} from '../services/studentHistory.js'
import {STATUS} from './status.js'
import {pickFields} from '../services/catalog.js'
import Student from '../models/Student.js'

test('Kỳ học theo giờ Việt Nam và cảnh báo bảo lưu',()=>{
  const now=currentPeriod(new Date('2026-12-31T17:00:00Z'))
  assert.equal(now,periodKey('2026-2027','Spring'))
  assert.equal(periodLabel('2026-2027','Fall'),'Fall 2026')
  const leave=standingUpdate({}, {standing:'reserved',year:2024,term:'Spring'},now)
  assert.equal(withStanding(leave,now-2).leaveWarning,'')
  assert.equal(withStanding(leave,now-1).elapsed,9)
  assert.ok(withStanding(leave,now-1).leaveWarning)
  assert.throws(()=>standingUpdate(leave,{confirmReset:true},now-1),{status:409})
  assert.equal(withStanding(leave,now).canReset,true)
  const reset=standingUpdate(leave,{confirmReset:true},now)
  assert.equal(reset.resetBefore,now)
  assert.equal(reset.standing,'active')
  assert.deepEqual(pickFields(Student,reset),{})
  assert.throws(()=>standingUpdate(reset,{standing:'reserved',year:2028,term:'Fall'},now),{status:400})
  for(const standing of ['voluntary','forced'])assert.equal(standingUpdate(leave,{standing}).standing,standing)
})

test('Giữ lịch sử học lại, tách lần học sau đặt lại',()=>{
  const rows=attempts([1,2,3].map(order=>({subject:'A',order,status:STATUS.FAILED})),1)
  assert.equal(rows.length,3)
  assert.equal(rows[0].attempt,1)
  assert.equal(rows[1].attempt,2)
  assert.match(rows[1].history,/Trước đặt lại.*Chưa học lại/)
  assert.match(rows[2].history,/Đã học lại/)
})
