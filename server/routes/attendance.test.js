import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import jwt from 'jsonwebtoken'
import {createApp} from '../app.js'
import bcrypt from 'bcryptjs'
import {schoolEmail,checkAccess,createLecturer} from '../services/lecturers.js'
import User from '../models/User.js'
import Setting from '../models/Setting.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Teacher from '../models/Teacher.js'
import Department from '../models/Department.js'
import AcademicEvent from '../models/AcademicEvent.js'

test('Email tổ chức, không nhận tên miền giả',()=>{
  assert.equal(schoolEmail(' GV.A@FPT.EDU.VN '),'gv.a@fpt.edu.vn')
  assert.equal(schoolEmail('gv@fe.edu.vn'),'gv@fe.edu.vn')
  for(const v of ['gv@fpt.edu.vn.example','a@@fe.edu.vn','@fe.edu.vn','a@gmail.com'])assert.throws(()=>schoolEmail(v),{status:400})
})

test('Cấp tài khoản bằng email và chỉ lưu mật khẩu đã băm',async t=>{
  t.mock.method(User.db,'transaction',fn=>fn(null))
  t.mock.method(Setting,'updateOne',()=>({}))
  t.mock.method(User,'exists',()=>({session:()=>false}))
  let saved
  t.mock.method(User,'create',([fields])=>[saved=new User(fields)])
  t.mock.method(Teacher,'findOneAndUpdate',(filter,change)=>new Teacher({...filter,...change.$set}))
  const {teacher,credentials}=await createLecturer({fullName:'Giảng viên',email:'GV@FE.EDU.VN'})
  assert.equal(saved.username,'gv@fe.edu.vn')
  assert.ok(saved._id.equals(teacher.user))
  assert.equal(saved.mustChangePassword,true)
  assert.ok(await bcrypt.compare(credentials.password,saved.passwordHash))
  assert.equal(saved.password,undefined)
  assert.equal(teacher.password,undefined)
})

test('Giảng viên phải có lớp hoặc được giao sự kiện trong kỳ',async t=>{
  const u=new User({role:'lecturer'})
  const period={schoolYear:'2026-2027',term:'Fall',start:'2000-01-01',end:'2099-12-31'}
  t.mock.method(Setting,'findOne',()=>({periods:[period]}))
  t.mock.method(Teacher,'find',()=>({lean:()=>[]}))
  t.mock.method(CourseClass,'distinct',()=>[])
  const events=[]
  t.mock.method(AcademicEvent,'find',q=>{
    assert.equal(q.term,period.term)
    assert.equal(q.schoolYear,period.schoolYear)
    assert.equal(q.state.$ne,'cancelled')
    return {lean:()=>events}
  })
  t.mock.method(Department,'exists',()=>true)
  await assert.rejects(checkAccess(u),{status:403})
  events.push({lecturer:u._id})
  await checkAccess(u)
  assert.equal(u.access,'event')
})

test('HTTP · chỉ giảng viên trực tiếp xác nhận bù một lần, khôi phục không dùng lượt bù',async t=>{
  const secret='test-only'
  const users=['lecturer','lecturer','training','department_head'].map(role=>new User({role,username:role,fullName:'Tên '+role,email:role+'@fe.edu.vn',mustChangePassword:false}))
  const [teacher,other,manager,head]=users
  t.mock.method(User,'findById',id=>users.find(u=>u.id===id))
  t.mock.method(Setting,'findOne',()=>({periods:[{schoolYear:'2026-2027',term:'Fall',start:'2000-01-01',end:'2099-12-31'}]}))
  t.mock.method(Teacher,'find',()=>({lean:()=>users.map(u=>({_id:u._id,user:u._id}))}))
  t.mock.method(Teacher,'exists',q=>teacher._id.equals(q.user)&&teacher._id.equals(q._id))
  t.mock.method(CourseClass,'distinct',()=>users.map(u=>u._id))
  t.mock.method(AcademicEvent,'find',()=>({lean:()=>[]}))
  t.mock.method(CourseClass,'findById',()=>({lean:()=>({teacher:teacher._id})}))
  const date=new Date('2026-12-10')
  const entry={attendance:[1,2,3].map(shift=>({date,shift,status:'absent'}))}
  t.mock.method(Enrollment,'findById',()=>({lean:()=>entry}))
  t.mock.method(Enrollment,'updateOne',(filter,update,options)=>{
    const audit=update.$push.corrections
    assert.equal(audit.fullName,'Tên '+audit.by)
    assert.equal(audit.email,audit.by+'@fe.edu.vn')
    assert.equal(options.arrayFilters[0]['lesson.shift'],audit.shift)
    if(audit.action==='makeup')assert.equal(filter['attendance.status'].$ne,'makeup')
    Object.assign(entry.attendance[audit.shift-1],{status:audit.to,absenceReason:audit.reason})
    return {matchedCount:1}
  })
  const server=createApp({secret}).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  async function call(u,shift,action,status){
    const cookie='session='+jwt.sign({version:0},secret,{subject:u.id})
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/attendance/test',{
      method:'PATCH',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({shift,date,action,reason:'Ốm',fullName:'Sai',email:'wrong@fe.edu.vn'})})
    assert.equal(res.status,status)
  }
  await call(other,1,'reason',403)
  await call(head,1,'restore',403)
  await call(teacher,1,'makeup',400)
  await call(manager,1,'reason',200)
  await call(manager,1,'makeup',403)
  await call(teacher,2,'restore',200)
  await call(teacher,1,'makeup',200)
  await call(teacher,3,'reason',200)
  await call(teacher,3,'makeup',409)
  assert.deepEqual(entry.attendance.map(s=>s.status),['makeup','present','absent'])
})
