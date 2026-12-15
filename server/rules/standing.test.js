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
  const leave=standingUpdate({admission:now-9}, {standing:'reserved',year:2024,term:'Spring'},now)
  const records=[{period:now-8,subject:'A',participated:true,passed:false}]
  assert.equal(withStanding(leave,now-1,records).canContinue,false)
  assert.equal(withStanding(leave,now,records).canContinue,true)
  assert.equal(withStanding(leave,now,records).canReset,false)
  assert.equal(withStanding(leave,now+2,records).canReset,true)
  assert.equal(withStanding(leave,now+2,[...records,{period:now,subject:'A',passed:true}]).canReset,false)
  assert.throws(()=>standingUpdate(leave,{confirmReset:true},now),{status:409})
  assert.throws(()=>standingUpdate(leave,{standing:'active'},now,records),{status:409})
  const body={confirm:true,newCode:'PA00002',action:'continue'}
  const student={...leave,code:'PA00001'}
  for(const newCode of ['PA00001','bad',''])assert.throws(()=>standingUpdate(student,{...body,newCode},now,records),{status:400})
  const update=standingUpdate(student,body,now,records)
  assert.equal(update.resetBefore,undefined)
  const next={...student,...update,codeHistory:[{from:student.code,action:'continue',period:now}]}
  assert.equal(withStanding(next,now+1,records).canContinue,false)
  const reset=standingUpdate(next,{confirm:true,newCode:'PA00003',action:'reset'},now+2,records)
  assert.equal(reset.resetBefore,now+2)
  assert.equal(withStanding({...next,...reset},now+2,records).elapsed,0)
  assert.deepEqual(withStanding({...next,...reset},now+2,records).debts,[])
  assert.deepEqual(pickFields(Student,{resetBefore:1,usedCodes:[],admission:1,codeHistory:[]}),{})
  for(const standing of ['voluntary','forced'])assert.equal(standingUpdate(leave,{standing}).standing,standing)
})

test('Ba kỳ hoàn tất không học, kể cả bảo lưu, cảnh báo không tự thôi học',()=>{
  const s={admission:6000,standing:'reserved',leaveStart:6001}
  const records=[{period:6000,participated:true},{period:6002,participated:false}]
  assert.equal(withStanding(s,6003,records).withdrawalWarning,false)
  assert.equal(withStanding(s,6004,records).withdrawalWarning,true)
  assert.equal(withStanding(s,6004,records).standing,'reserved')
  assert.equal(withStanding(s,6004,[...records,{period:6004,participated:true}]).withdrawalWarning,false)
  assert.equal(withStanding({...s,standing:'forced'},6004,records).withdrawalWarning,false)
})

test('Giữ lịch sử học lại, tách lần học sau đặt lại',()=>{
  const rows=attempts([1,2,3].map(order=>({subject:'A',order,status:STATUS.FAILED})),1)
  assert.equal(rows.length,3)
  assert.equal(rows[0].attempt,1)
  assert.equal(rows[1].attempt,2)
  assert.match(rows[1].history,/Trước đặt lại.*Chưa học lại/)
  assert.match(rows[2].history,/Đã học lại/)
})
