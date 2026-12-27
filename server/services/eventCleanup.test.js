import test from 'node:test'
import assert from 'node:assert/strict'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import User from '../models/User.js'
import Notification from '../models/Notification.js'
import {due,remindCleanup} from './eventCleanup.js'
import {evaluateSubject} from '../rules/status.js'
import {reasonOf} from '../rules/report.js'
import {writeWorkbook} from './excel.js'
import {read} from 'xlsx'

test('Đủ 18 tháng theo lịch, xử lý ngày cuối tháng và năm nhuận',()=>{
  const event={state:'completed',eventDate:'2022-08-31'}
  assert.equal(due(event,'2024-02-28'),false)
  assert.equal(due(event,'2024-02-29'),true)
  event.state='cancelled'
  event.eventDate='2023-08-31'
  assert.equal(due(event,'2025-02-28'),true)
  event.state='ongoing'
  assert.equal(due(event,'2026-12-31'),false)
  event.state='completed'
  for(const eventDate of ['','2024-02-31',null])assert.equal(due({...event,eventDate},'2026-12-31'),false)
})

test('Tỷ lệ vắng theo tổng buổi, lý do trượt ngắn, Excel lưu phần trăm dạng số',()=>{
  const result=evaluateSubject({totalSessions:18,maxAbsences:3,sessions:Array(4).fill('absent')})
  assert.equal(result.absencePercent,22.2)
  assert.equal(reasonOf(result),'Vắng 4/3')
  const book=read(writeWorkbook('Test',[['%'],[result.absencePercent/100]],0),{type:'buffer'})
  assert.equal(book.Sheets.Test.A2.t,'n')
  assert.equal(book.Sheets.Test.A2.w,'22.2%')
})

test('Chạy nhắc nhiều lần chỉ giữ một thông báo, giữ trạng thái đã đọc, không xóa ZIP',async t=>{
  const event={_id:'event',state:'completed',eventDate:'2020-08-01',name:'Test'}
  const notices=new Map()
  t.mock.method(AcademicEvent,'find',()=>({select:()=>({session:()=>({lean:()=>[event]})})}))
  t.mock.method(EventArchive,'aggregate',()=>({session:()=>[{_id:'file',event:event._id,bytes:123}]}))
  t.mock.method(User,'distinct',async(key,filter)=>{
    assert.deepEqual(filter,{role:'super_admin',isLocked:false})
    return ['admin']
  })
  t.mock.method(Notification,'deleteMany',async()=>({}))
  t.mock.method(Notification,'updateOne',(key,update,options)=>({exec:async()=>{
    assert.equal(options.upsert,true)
    assert.deepEqual(key,{type:'cleanup',event:'event',recipient:'admin'})
    const id=JSON.stringify(key)
    if(!notices.has(id))notices.set(id,update.$setOnInsert)
  }}))
  await remindCleanup()
  const [notice]=notices.values()
  notice.readAt=new Date()
  await remindCleanup()
  assert.equal(notices.size,1)
  assert.ok([...notices.values()][0].readAt)
})
