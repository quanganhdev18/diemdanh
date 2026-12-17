import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateSubject,STATUS,attendancePolicy} from './status.js'
test('Một lượt bù cho mọi thời lượng, điểm số cũ không chi phối kết quả',()=>{
  for(const totalSessions of [1,9,15,18,30]){
    assert.equal(attendancePolicy({totalSessions,makeupLimit:4}).makeupLimit,1)
    const r=evaluateSubject({totalSessions,maxAbsences:0,sessions:Array(totalSessions).fill('present'),examScore:0})
    assert.equal(r.status,STATUS.PASSED)
  }
  assert.equal(evaluateSubject({totalSessions:9,sessions:['absent','makeup']}).absences,1)
  assert.equal(evaluateSubject({totalSessions:9,sessions:['absent','absent']}).status,STATUS.FAILED)
  assert.equal(evaluateSubject({totalSessions:18,sessions:['absent','absent']}).status,STATUS.AT_RISK)
})
