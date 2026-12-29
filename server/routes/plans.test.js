import {Writable} from 'node:stream'
import {maxZip} from '../services/eventZip.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import {createApp} from '../app.js'
import AcademicEvent from '../models/AcademicEvent.js'
import Department from '../models/Department.js'
import EventArchive from '../models/EventArchive.js'
import Notification from '../models/Notification.js'
import Teacher from '../models/Teacher.js'
import CourseClass from '../models/CourseClass.js'
import Setting from '../models/Setting.js'
import User from '../models/User.js'
import {writeWorkbook} from '../services/excel.js'

test('Giao sự kiện trong bộ môn, gửi ZIP, trả lại và duyệt đúng phiên bản',async t=>{
  const secret='test-only'
  const users=['department_head','lecturer','lecturer','department_head'].map(role=>
    new User({role,username:role,fullName:'Tên '+role,email:role+'@fe.edu.vn',mustChangePassword:false}))
  const [head,lecturer,other,anotherHead]=users
  const folder=new mongoose.Types.ObjectId()
  t.mock.method(Notification,'insertMany',async()=>[])
  const department=new mongoose.Types.ObjectId()
  t.mock.method(AcademicEvent,'exists',async q=>event?.lecturer.equals(q.lecturer))
  let event,file
  t.mock.method(Setting,'findOne',()=>({periods:[{schoolYear:'2026-2027',term:'Fall',start:'2000-01-01',end:'2099-12-31'}]}))
  t.mock.method(Teacher,'find',()=>({lean:()=>[lecturer,other].map(u=>({_id:u._id,user:u._id}))}))
  t.mock.method(CourseClass,'distinct',()=>[lecturer._id,other._id])
  t.mock.method(AcademicEvent,'find',()=>({lean:()=>[]}))
  t.mock.method(User,'findById',async id=>users.find(u=>u._id.equals(id)))
  t.mock.method(User,'exists',async query=>lecturer._id.equals(query._id))
  t.mock.method(Department,'exists',async query=>head._id.equals(query.head)&&lecturer._id.equals(query.lecturers))
  t.mock.method(Department,'distinct',async (key,query)=>key==='_id'?[department]:lecturer._id.equals(query.lecturers)?[head._id]:[])
  t.mock.method(mongoose.connection,'transaction',work=>work(null))
  t.mock.method(AcademicEvent,'create',async ([fields])=>{
    event=new AcademicEvent({...fields,folders:[{name:'ZIP',_id:folder}]})
    await event.validate()
    return [event]
  })
  t.mock.method(AcademicEvent,'findOne',()=>({select:()=>({session:()=>({state:event.state})})}))
  t.mock.method(AcademicEvent,'findOneAndUpdate',async (filter,change)=>{
    if(filter.$or)filter.lecturer=filter.$or[0].lecturer
    if(!event._id.equals(filter._id))return null
    if(filter.lecturer && (!event.lecturer.equals(filter.lecturer)||!filter.assignee.$in.some(id=>event.assignee.equals(id))))return null
    if(!filter.lecturer && !event.assignee.equals(filter.assignee))return null
    if(filter.planFile && (filter.planFile.$ne?event.planFile?.equals(filter.planFile.$ne):!event.planFile?.equals(filter.planFile)))return null
    if(filter.planState && !(filter.planState.$in??[filter.planState]).includes(event.planState))return null
    if(change.$push)event.log.push(change.$push.log)
    if(change.$set)event.set(change.$set)
    return event
  })
  t.mock.method(EventArchive,'create',async ([fields])=>{
    file=new EventArchive(fields)
    await file.validate()
    return [file]
  })
  t.mock.method(EventArchive,'exists',q=>({session:()=>file.event.equals(q.event)&&file.author.equals(q.author)&&file._id.equals(q._id)}))
  const server=createApp({secret}).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port+'/api/events'
  async function post(user,path,body,expected){
    const headers={cookie:'session='+jwt.sign({version:0},secret,{subject:String(user._id)})}
    if(!(body instanceof FormData)){
      headers['content-type']='application/json'
      body=JSON.stringify(body)
    }
    const response=await fetch(base+path,{method:'POST',headers,body})
    assert.equal(response.status,expected,path)
    return response.json()
  }
  await post(head,'',{name:'Test',lecturer:other.id},400)
  const draft={schoolYear:'2026-2027',term:'Fall',name:'Test',lecturer:lecturer.id}
  await post(head,'',{...draft,startsAt:'2026-12-31T12:00'},400)
  await post(head,'',{...draft,startsAt:'2026-12-31T12:00',endsAt:'2026-12-31T11:00'},400)
  await post(head,'',{...draft,startsAt:'2099-12-31T23:30',endsAt:'2100-01-01T01:00'},201)
  assert.equal(event.eventDate,'2099-12-31')
  assert.equal(event.state,'planned')
  assert.ok(event.assignee.equals(head._id))
  assert.ok(event.department.equals(department))
  const root='/'+event.id
  await post(lecturer,'',{name:'Test'},403)
  function zip(bytes){
    const form=new FormData()
    form.set('folder',String(folder))
    form.set('archive',new Blob([bytes]),'test.zip')
    return form
  }
  await post(lecturer,root+'/archives',zip('invalid'),400)
  const bytes=writeWorkbook('Test',[[1]])
  await post(other,root+'/archives',zip(bytes),404)
  await post(lecturer,root+'/archives',zip(bytes),200)
  assert.deepEqual(Buffer.from(file.data),bytes)
  const plan=(user,action,status,fileId=file.id)=>post(user,root+'/plan',{action,fileId},status)
  await plan(other,'submit',404)
  await plan(lecturer,'submit',200)
  await plan(lecturer,'approve',403)
  await plan(anotherHead,'approve',409)
  await plan(head,'approve',409,String(folder))
  await plan(head,'return',400)
  await post(head,root+'/plan',{action:'return',fileId:file.id,reason:'Điều chỉnh'},200)
  await plan(lecturer,'submit',200)
  await plan(head,'approve',200)
  await plan(lecturer,'submit',409)
  assert.equal(event.planState,'approved')
  assert.equal(event.log[0].fullName,lecturer.fullName)
  assert.equal(event.log[0].email,lecturer.email)
  assert.equal(event.log[1].fullName,head.fullName)
  assert.equal(event.log[1].email,head.email)
  assert.equal(event.log[1].reason,'Điều chỉnh')
  await plan(lecturer,'revise',409)
  await post(lecturer,root+'/archives',zip(bytes),200)
  await plan(lecturer,'revise',200)
  assert.equal(event.planState,'pending')
  await plan(head,'approve',200)
  assert.equal(event.log.length,6)
  const driveUrl='https://drive.google.com/file/d/test/view'
  await post(lecturer,root+'/plan',{action:'revise',driveUrl,fileId:file.id},400)
  await post(lecturer,root+'/plan',{action:'revise',driveUrl:'https://drive.google.com.invalid/x'},400)
  await post(lecturer,root+'/plan',{action:'revise',driveUrl},200)
  assert.equal(event.planFile,null)
  assert.equal(event.driveUrl,driveUrl)
  await post(head,root+'/plan',{action:'approve',driveUrl},200)

  // Đẩy thư mục trung tâm ra cuối tệp để kiểm tra đúng biên tải lên.
  const end=bytes.length-22
  const offset=bytes.readUInt32LE(end+16)
  const tail=Buffer.from(bytes.subarray(offset))
  tail.writeUInt32LE(maxZip-tail.length,tail.length-6)
  const chunk=new Blob([Buffer.alloc(1024*1024)])
  const padding=maxZip-bytes.length
  const large=new Blob([bytes.subarray(0,offset),...Array(Math.floor(padding/chunk.size)).fill(chunk),
    chunk.slice(0,padding%chunk.size),tail])
  const original=mongoose.connection.db
  mongoose.connection.db={collection:()=>({})}
  t.after(()=>{mongoose.connection.db=original})
  let streamed=0
  t.mock.method(mongoose.mongo.GridFSBucket.prototype,'openUploadStreamWithId',()=>
    new Writable({write(chunk,encoding,done){streamed+=chunk.length;done()}}))
  await post(lecturer,root+'/archives',zip(large),200)
  assert.equal(streamed,maxZip)
  assert.ok(file.gridId)
  assert.equal(file.sizeBytes,maxZip)
  await post(lecturer,root+'/archives',zip(new Blob([large,'x'])),413)
  assert.equal(streamed,maxZip)
})
