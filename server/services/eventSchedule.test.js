import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import {eventState,scheduleFields,vietnamMinute} from '../rules/eventSchedule.js'
import {syncEvent,syncSchedules} from './eventSchedule.js'
import AcademicEvent from '../models/AcademicEvent.js'
import User from '../models/User.js'
import Notification from '../models/Notification.js'

const startsAt='2026-12-31T23:30',endsAt='2027-01-01T00:30'
const event={_id:'event',name:'Test',assignee:'head',lecturer:'lecturer',state:'planned',planState:'approved',startsAt,endsAt}

test('Giờ Việt Nam, qua năm, đầu và cuối khoảng, chưa duyệt, hủy và dữ liệu cũ',()=>{
  assert.equal(vietnamMinute(new Date('2026-12-31T17:30:00Z')),endsAt)
  assert.equal(eventState(event,'2026-12-31T23:29'),'planned')
  assert.equal(eventState(event,startsAt),'ongoing')
  assert.equal(eventState(event,'2027-01-01T00:29'),'ongoing')
  assert.equal(eventState(event,endsAt),'completed')
  assert.equal(eventState({...event,state:'cancelled'},startsAt),'cancelled')
  for(const planState of ['pending','draft','returned'])assert.equal(eventState({...event,planState},endsAt),'planned')
  assert.equal(eventState({state:'ongoing',eventDate:'2026-12-31'},endsAt),'ongoing')
})

test('Lịch cần đủ hai mốc hợp lệ, lấy ngày tổ chức theo ngày bắt đầu',()=>{
  assert.deepEqual(scheduleFields({startsAt,endsAt}),{startsAt,endsAt,eventDate:'2026-12-31'})
  for(const body of [{startsAt},{endsAt},{startsAt,endsAt:startsAt},{startsAt:endsAt,endsAt:startsAt},
    {startsAt:'2026-02-29T08:00',endsAt},{startsAt:'2026-12-31T24:00',endsAt},{startsAt:'08:00',endsAt}]){
    assert.throws(()=>scheduleFields(body),{status:400})
  }
})

test('Hai tiến trình chỉ báo một lần cho từng người và khôi phục sau gián đoạn',async t=>{
  let stored={...event}
  const notices=[]
  t.mock.method(User,'distinct',(key,q)=>{
    assert.deepEqual(q,{role:{$in:['super_admin','training']},isLocked:false})
    return {session:()=>['admin','training']}
  })
  t.mock.method(Notification,'insertMany',async rows=>notices.push(...rows))
  t.mock.method(AcademicEvent,'findOneAndUpdate',async (filter,update)=>{
    if(filter.state!==stored.state)return null
    stored={...stored,...update.$set}
    return stored
  })
  await Promise.all([syncEvent(event,null,startsAt),syncEvent(event,null,startsAt)])
  assert.equal(stored.state,'ongoing')
  assert.deepEqual(notices.map(n=>n.recipient).sort(),['admin','head','lecturer','training'])
  assert.match(notices[0].message,/Chưa tổ chức → Đang tổ chức · 23:30 · 31\/12\/2026/)
  t.mock.method(mongoose.connection,'transaction',cb=>cb(null))
  t.mock.method(AcademicEvent,'find',filter=>{
    assert.equal(filter.deletedAt,null)
    assert.equal(filter.planState,'approved')
    return {select:()=>({lean:()=>[stored]})}
  })
  await syncSchedules(endsAt)
  await syncSchedules(endsAt)
  assert.equal(stored.state,'completed')
  assert.equal(notices.length,8)
  assert.match(notices[7].message,/Đang tổ chức → Hoàn thành/)
  stored={...event}
  await syncSchedules(endsAt)
  assert.equal(stored.state,'completed')
  assert.equal(notices.length,12)
  assert.match(notices[11].message,/Chưa tổ chức → Hoàn thành/)
})
