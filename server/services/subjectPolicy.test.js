import test from 'node:test'
import assert from 'node:assert/strict'
import {checkPolicy,planPolicyChange} from './subjectPolicy.js'
import {attendancePolicy,evaluateSubject,STATUS} from '../rules/status.js'

const policy={totalSessions:15,maxAbsences:4,makeupLimit:0}
test('Ba số bắt buộc, cho phép 0 buổi bù và 0 buổi vắng',()=>{
  checkPolicy({...policy,maxAbsences:0})
  for(const bad of [{totalSessions:0},{totalSessions:1.5},{makeupLimit:undefined},{maxAbsences:-1},{maxAbsences:16}]){
    assert.throws(()=>checkPolicy({...policy,...bad}),{status:400})
  }
})
test('Môn 15 buổi, hai lần vắng liên tiếp hoặc chạm giới hạn mới cảnh báo',()=>{
  const status=s=>evaluateSubject({...policy,sessions:[...s].map(v=>v==='A'?'absent':'present')}).status
  assert.equal(status('AA'),STATUS.AT_RISK)
  assert.equal(status('AAP'),STATUS.STUDYING)
  assert.equal(status('APAPA'),STATUS.STUDYING)
  assert.equal(status('APAPAPA'),STATUS.AT_RISK)
  assert.equal(status('APAPAPAPA'),STATUS.BANNED)
  assert.equal(evaluateSubject({...policy,maxAbsences:0}).status,STATUS.STUDYING)
})
test('Lớp hoàn thành giữ quy định, lớp đang học không mất buổi đã nhập',()=>{
  const rows=[{class:'done',attendance:Array(15)},{class:'active',attendance:Array(8)}]
  const next={totalSessions:10,maxAbsences:2,makeupLimit:1}
  assert.deepEqual(planPolicyChange(rows,policy,next),{completed:['done'],active:['active']})
  assert.throws(()=>planPolicyChange(rows,policy,{...next,totalSessions:7}),{status:409})
  assert.deepEqual(attendancePolicy(next,{attendancePolicy:policy}),policy)
})
