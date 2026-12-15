import CourseClass from '../models/CourseClass.js'
import {seedPeriods,syncClassPeriods,requirePeriod} from './periodCatalog.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import Setting from '../models/Setting.js'
import {validatePeriod,savePeriod} from './academicChanges.js'

const value={schoolYear:'2026-2027',term:'Fall',current:true,start:'2026-09-01',end:'2026-12-25',
  block1:{start:'2026-09-01',end:'2026-10-20'},block2:{start:'2026-11-02',end:'2026-12-25'}}

test('Cho phép nghỉ giữa hai Block, nối liền ngày và Block một ngày',()=>{
  assert.deepEqual(validatePeriod(value),value)
  for(const start of ['2026-10-21','2026-12-25']){
    const input={...value,block2:{...value.block2,start}}
    assert.deepEqual(validatePeriod(input),input)
  }
})

test('API từ chối sai mốc đầu, cuối, trùng ngày, đảo ngày, thiếu Block và ngày giả',async()=>{
  for(const change of [
    {block1:{...value.block1,start:'2026-09-02'}},
    {block2:{...value.block2,end:'2026-12-24'}},
    {block2:{...value.block2,start:'2026-10-20'}},
    {block2:{...value.block2,start:'2026-09-15'}},
    {block1:{...value.block1,end:'2026-08-31'}},
    {block2:{...value.block2,start:'2027-01-01'}},
    {block1:{...value.block1,end:'2026-09-31'}},
    {block1:null},{block2:{}},{end:value.start},{end:'2026-01-01'}
  ])await assert.rejects(savePeriod({body:{...value,...change}},{}),{status:400})
})

test('Lưu thời gian hai Block, cập nhật kỳ cũ, giữ kiểm tra chồng học kỳ',async t=>{
  const old={term:'Summer',schoolYear:'2025-2026',current:true,start:'2026-05-01',end:'2026-08-31'}
  const doc=new Setting({periods:[old,{term:value.term,schoolYear:value.schoolYear,start:value.start,end:value.end}]})
  t.mock.method(mongoose.connection,'transaction',work=>work(null))
  t.mock.method(Setting,'findOne',()=>({session:async()=>doc}))
  t.mock.method(doc,'save',()=>doc.validate())
  await savePeriod({body:value},{json:rows=>{
    assert.equal(rows.length,2)
    assert.equal(rows[0].current,false)
    assert.equal(rows[0].block1,undefined)
    assert.deepEqual(rows[1].toObject(),value)
  }})
  const start='2026-08-31'
  await assert.rejects(savePeriod({body:{...value,start,block1:{...value.block1,start}}},{}),{status:409})
})

test('Khởi động lại chỉ thêm kỳ thiếu, không tự đặt ngày và không nhân đôi',async t=>{
  const legacy={schoolYear:'2025-2026',term:'Summer'}
  const settings={periods:[value]}
  t.mock.method(CourseClass,'aggregate',async()=>[value,legacy,legacy].map(_id=>({_id})))
  t.mock.method(Setting,'findOne',async()=>settings)
  t.mock.method(Setting,'updateOne',async(_,update)=>settings.periods.push(update.$push.periods))
  await syncClassPeriods()
  await syncClassPeriods()
  assert.deepEqual(settings.periods,[value,legacy])
  await requirePeriod(value.schoolYear,value.term)
  await assert.rejects(requirePeriod(legacy.schoolYear,legacy.term),{status:400})
  await assert.rejects(requirePeriod(value.schoolYear,'Spring'),{status:400})
})

test('Seed giữ lịch thủ công và bổ sung lịch mẫu cho kỳ còn trống',async t=>{
  const settings={periods:[structuredClone(value),{schoolYear:'2025-2026',term:'Spring'}]}
  t.mock.method(Setting,'findOne',()=>({session:()=>settings}))
  t.mock.method(Setting,'updateOne',async(_,update)=>Object.assign(settings,update.$set))
  await seedPeriods([value,...settings.periods],null)
  assert.deepEqual(settings.periods[0],value)
  assert.equal(settings.periods[1].block2.start,'2026-03-01')
  assert.equal(settings.periods[1].block2.end,'2026-04-30')
})
