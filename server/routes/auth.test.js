import EventArchive from '../models/EventArchive.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User, { ROLES } from '../models/User.js'
import Department from '../models/Department.js'
import AcademicEvent from '../models/AcademicEvent.js'
import Setting from '../models/Setting.js'
import Major from '../models/Major.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import Notification from '../models/Notification.js'
import Teacher from '../models/Teacher.js'
import Student from '../models/Student.js'
import Subject from '../models/Subject.js'
import StudentGroup from '../models/StudentGroup.js'
import { createApp } from '../app.js'

// Chạy HTTP, middleware, JWT, bcrypt thật. Thay lớp lưu trữ bằng dữ liệu trong RAM.
test('API đăng nhập và phân quyền', async t => {
  const password = 'Temporary123'
  const passwordHash = await bcrypt.hash(password, 4)
  const users = ROLES.map(role => new User({ username: role, role, passwordHash, mustChangePassword: false }))
  users[3].email='lecturer@fpt.edu.vn'
  const setting = { periods:[{schoolYear:'2026-2027',term:'Fall',start:'2000-01-01',end:'2099-12-31'}], forcePasswordChange: true }
  const byId = id => users.find(user => String(user._id) === String(id))
  const lookup = user => ({
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
    select: () => user,
    session: () => user,
  })
  t.mock.method(User, 'findOne', ({ username,email,role }) => lookup(users.find(u =>
    role==='lecturer' ? u.role==='lecturer' && u.email===email :
      u.role!==role?.$ne && u.username===username)))
  t.mock.method(User, 'findById', id => lookup(byId(id)))
  t.mock.method(User, 'find', filter => ({ sort: () => users.filter(u => filter.role.$in.includes(u.role)) }))
  t.mock.method(User, 'create', fields => {
    const user = new User(fields)
    users.push(user)
    return user
  })
  const update = (id, changes) => {
    const user = byId(id)
    if (!user) return null
    user.set(changes.$set)
    user.sessionVersion += changes.$inc?.sessionVersion ?? 0
    return user
  }
  t.mock.method(User, 'findOneAndUpdate', (filter, changes) => {
    const user = byId(filter._id)
    if (!user || !filter.role.$in.includes(user.role)) return null
    if (filter.passwordHash && (user.isLocked || user.passwordHash !== filter.passwordHash)) return null
    return update(user._id, changes)
  })

  t.mock.method(User, 'exists', filter => lookup(users.find(u =>
    String(u._id) !== String(filter._id.$ne) && u.role === 'super_admin' && !u.isLocked)))
  t.mock.method(mongoose.connection, 'transaction', callback => callback(null))
  t.mock.method(Setting, 'findOne', () => setting)
  t.mock.method(Setting, 'updateOne', (_, update) => Object.assign(setting, update.$set))
  for (const model of [CourseClass, Enrollment, Student, Subject, Major, StudentGroup]) {
    t.mock.method(model, 'find', () => ({ lean: () => [] }))
  }

  for (const model of [Teacher,Student,Department,Subject,StudentGroup,CourseClass,Enrollment]) t.mock.method(model,'distinct',async () => [])
  t.mock.method(Teacher,'find',()=>({lean:()=>[{user:users[3]._id,_id:users[3]._id}]}))
  t.mock.method(CourseClass,'distinct',async key=>key==='teacher'?[users[3]._id]:[])
  t.mock.method(AcademicEvent,'find',()=>({lean:()=>[]}))
  t.mock.method(Notification,'insertMany',async()=>[])
  t.mock.method(Notification,'find',()=>({sort:()=>({lean:()=>[]})}))
  const server = createApp({ secret: randomBytes(32).toString('hex'), secure: true }).listen(0, '127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}/api`
  const call = (path, method = 'GET', cookie = '', body) => fetch(url + path, {
    method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  const login = (username, value = password) => call('/auth/login', 'POST', '', { username, password: value })
  const cookieOf = res => res.headers.get('set-cookie').split(';')[0]
  const cookies = {}
  for (const role of ROLES) {
    const res = await login(role==='lecturer'?users[3].email:role)
    assert.equal(res.status, 200)
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Max-Age=28800']) assert.ok(res.headers.get('set-cookie').includes(flag))
    assert.equal((await res.json()).passwordHash, undefined)
    cookies[role] = cookieOf(res)
  }
  const admin = cookies.super_admin
  await t.test('Chỉ Đào tạo được xem và xác nhận dọn đúng phiên bản ZIP',async t=>{
    const event={_id:new mongoose.Types.ObjectId(),name:'Test',eventDate:'2020-01-01',state:'completed'}
    const file={_id:new mongoose.Types.ObjectId(),event:event._id,bytes:123}
    const path='/events/'+event._id+'/cleanup'
    for(const role of ['training','lecturer','department_head']){
      assert.equal((await call('/events/cleanup','GET',cookies[role])).status,403)
      assert.equal((await call(path,'POST',cookies[role],{})).status,403)
    }
    t.mock.method(AcademicEvent,'find',()=>({select:()=>({session:()=>({lean:()=>[event]})})}))
    let files=[file]
    t.mock.method(EventArchive,'aggregate',()=>({session:()=>files}))
    t.mock.method(Notification,'deleteMany',async()=>({}))
    t.mock.method(AcademicEvent,'updateOne',async (filter,update)=>{
      assert.deepEqual(update,{$addToSet:{cleanedFiles:{$each:[file._id]}}})
    })
    t.mock.method(EventArchive,'deleteMany',async q=>{
      assert.deepEqual(q,{event:event._id,_id:{$in:[file._id]}})
      files=[]
    })
    const [row]=await (await call('/events/cleanup','GET',admin)).json()
    assert.equal(row.bytes,123)
    assert.equal(row.count,1)
    assert.equal((await call(path,'POST',admin,{revision:'old'})).status,409)
    event.state='ongoing'
    assert.equal((await call(path,'POST',admin,row)).status,409)
    event.state='completed'
    assert.equal((await call(path,'POST',admin,row)).status,200)
    assert.equal((await call(path,'POST',admin,row)).status,409)
  })
  await t.test('Dung lượng ZIP theo vai trò, mốc 15 và 18 GB',async t=>{
    const path='/events/storage'
    const gb=1024**3
    let bytes=0
    t.mock.method(EventArchive,'aggregate',async pipeline=>{
      assert.deepEqual(pipeline[0].$group.bytes,{$sum:{$ifNull:['$sizeBytes',{$binarySize:'$data'}]}})
      return bytes?[{bytes}]:[]
    })
    for(const role of ['lecturer','department_head'])assert.equal((await call(path,'GET',cookies[role])).status,403)
    for(const [size,level] of [[0,'normal'],[15*gb,'normal'],[15*gb+1,'orange'],[18*gb,'orange'],[18*gb+1,'red'],[21*gb,'red']]){
      bytes=size
      for(const cookie of [admin,cookies.training])assert.deepEqual(await (await call(path,'GET',cookie)).json(),{bytes,level})
    }
  })
  await t.test('Chỉ khóa xóa khi đang tổ chức, xóa ZIP nhưng giữ lịch sử',async t=>{
    const id=String(new mongoose.Types.ObjectId())
    const path='/events/'+id
    const file=new mongoose.Types.ObjectId()
    let state='ongoing',deleted=false,removed=0
    t.mock.method(AcademicEvent,'exists',q=>({session:()=>q.deletedAt===null&&!deleted}))
    t.mock.method(AcademicEvent,'updateOne',async (q,update)=>{
      if(update.$addToSet){
        assert.deepEqual(update.$addToSet.cleanedFiles.$each,[file])
        return {matchedCount:1}
      }
      assert.equal(q.$nor[0].state,'ongoing')
      assert.equal(q.deletedAt,null)
      if(state===q.$nor[0].state)return {matchedCount:0}
      assert.ok(update.$set.deletedAt instanceof Date)
      assert.equal(update.$push.log.action,'delete')
      assert.equal(update.$push.log.by,'super_admin')
      deleted=true
      return {matchedCount:1}
    })
    t.mock.method(EventArchive,'find',()=>({select:()=>({session:()=>({lean:()=>[{_id:file}]})})}))
    t.mock.method(EventArchive,'deleteMany',async q=>{
      assert.equal(q.event,id)
      assert.deepEqual(q._id.$in,[file])
      removed++
    })
    t.mock.method(Notification,'deleteMany',async()=>({}))
    t.mock.method(User,'updateMany',async()=>({}))
    assert.equal((await call(path,'DELETE',admin)).status,409)
    assert.equal(removed,0)
    for(state of ['planned','completed','cancelled']){
      deleted=false
      assert.equal((await call(path,'DELETE',admin)).status,200)
      assert.equal((await call(path,'DELETE',admin)).status,404)
    }
    assert.equal(removed,3)
    assert.equal((await call('/events?deleted=1','GET',cookies.lecturer)).status,403)
  })
  await t.test('Chỉ Đào tạo được thêm tài khoản và cấp quyền Google', async t => {
    const cookie = cookies.training
    const path = '/users/'+users[2].id
    const grant = {googleEnabled:true}
    for (const role of ROLES) assert.equal((await call('/users','POST',cookie,{role})).status,403)
    assert.equal((await call(path,'PATCH',cookie,grant)).status,403)
    assert.equal((await call('/catalog/teachers','POST',cookie,{})).status,403)
    t.mock.method(Teacher,'findById',async()=>({user:null}))
    assert.equal((await call('/catalog/teachers/'+users[2].id,'PATCH',cookie,{})).status,403)
    assert.equal((await call(path,'PATCH',admin,grant)).status,400)
    users[2].email='head@fpt.edu.vn'
    t.mock.method(users[2],'save',async()=>users[2])
    assert.equal((await call(path,'PATCH',admin,grant)).status,200)
    cookies.department_head=cookieOf(await login('department_head'))
  })
  await t.test('quyền xem và hoàn tác lịch sử import', async () => {
    assert.equal((await call('/import/history', 'GET', cookies.department_head)).status, 403)
    assert.equal((await call('/import/history/id/undo', 'POST', cookies.training, {})).status, 403)
    assert.equal((await call('/import/history?uploadedDate=2026-02-30', 'GET', admin)).status, 400)
  })
  await t.test('trưởng bộ môn không được quản trị hoặc truy cập danh mục khác', async () => {
    for (const path of [
      '/catalog/classes','/catalog/majors','/departments','/department-heads','/import/history']) {
      assert.equal((await call(path,'GET',cookies.department_head)).status,403,path)
    }
    assert.equal((await call('/departments','POST',cookies.training,{})).status,400)
    const blocked=await call('/catalog/classes','POST',cookies.training,{schoolYear:'2027-2028',term:'Spring'})
    assert.equal(blocked.status,400)
    assert.match((await blocked.json()).error,/khai báo/)
    assert.equal((await call('/notifications','GET',cookies.department_head)).status,200)
  })
  await t.test('Đào tạo không thể gán một trưởng bộ môn hoặc giảng viên cho hai bộ môn',async t=>{
    t.mock.method(Major,'countDocuments',async()=>0)
    t.mock.method(User,'countDocuments',async()=>1)
    t.mock.method(User,'exists',async()=>true)
    t.mock.method(Department,'exists',async q=>q.$or.length>0)
    for(const body of [{head:users[2].id},{lecturers:[users[3].id]}]){
      const response=await call('/departments','POST',cookies.training,{name:'Test',majors:[],...body})
      assert.equal(response.status,409)
    }
  })
  await t.test('Chỉ đánh dấu đã đọc cho người nhận',async t=>{
    t.mock.method(Notification,'findOneAndUpdate',async q=>String(q.recipient)===users[3].id?{readAt:new Date()}:null)
    const path='/notifications/'+new mongoose.Types.ObjectId()+'/read'
    assert.equal((await call(path,'PATCH',cookies.training)).status,404)
    assert.equal((await call(path,'PATCH',cookies.lecturer)).status,200)
  })
  await t.test('trưởng bộ môn chỉ xem và cập nhật ảnh sự kiện được giao, kể cả sự kiện cũ và do quản trị tạo', async t => {
    const cookie = cookies.department_head
    const caller = users.find(u => u.role === 'department_head')
    const assignee = String(caller._id)
    const id = () => String(new mongoose.Types.ObjectId())
    const events = []
    const other = id()
    t.mock.method(User,'exists',async filter => [assignee,other].includes(filter._id))
    t.mock.method(AcademicEvent,'findOneAndUpdate',async ({_id:eventId},update) => {
      const event = events.find(e=>e._id===eventId)
      return Object.assign(event,update.$set)
    })
    t.mock.method(AcademicEvent,'create', async ([fields]) => {
      const event = {_id:id(),...fields}
      events.push(event)
      return [event]
    })
    for (const role of ['training','super_admin']) {
      const response = await call('/events','POST',cookies[role],{schoolYear:'2026-2027',term:'Fall',name:'Demo',assignee,createdByRole:'training'})
      assert.equal(response.status,201)
      assert.equal((await response.json()).createdByRole,role)
    }
    events.push({_id:id(),assignee}, {_id:id(),assignee:other,createdByRole:'training'})
    const own = events[0]._id
    const matches = filter => events.filter(event => Object.entries(filter).every(([k,v])=>k==='deletedAt'?(v===null?!event.deletedAt:!!event.deletedAt):event[k]===String(v)))
    t.mock.method(AcademicEvent,'find',filter=>({lean:()=>[],sort:()=>({lean:()=>matches(filter)})}))
    t.mock.method(AcademicEvent,'findOne',filter=>({...matches(filter)[0],select:()=>matches(filter).length
      ? {photo:{type:'image/png',data:Buffer.from('89504e470d0a1a0a','hex')}} : null}))
    t.mock.method(AcademicEvent,'updateOne',async filter=>({matchedCount:matches(filter).length}))
    const list = async session => (await call('/events','GET',session)).json()
    assert.deepEqual(await list(cookie),events.slice(0,3).map(e=>({...e,canDelete:true,bookmarked:false})))
    assert.equal((await list(admin)).length,4)
    assert.equal((await list(cookies.training)).length,4)
    assert.equal((await call('/events','POST',cookie,{})).status,400)
    assert.equal((await call('/events/'+own,'PATCH',cookie,{assignee})).status,400)
    assert.equal((await call('/events/'+own,'DELETE',cookies.lecturer)).status,403)
    assert.equal((await call('/events/'+own+'/photo','GET',admin)).status,404)
    for (const event of events.slice(0,3)) {
      assert.equal((await call('/events/'+event._id,'PATCH',admin,{assignee:other})).status,200)
      assert.equal((await call('/events/'+event._id+'/photo','GET',cookie)).status,403)
    }
    assert.deepEqual(await list(cookie),[])
    const adminEvent = events[1]
    assert.equal((await call('/events/'+adminEvent._id,'PATCH',admin,{assignee})).status,200)
    assert.deepEqual(await list(cookie),[{...adminEvent,canDelete:true,bookmarked:false}])
    assert.equal(adminEvent.createdByRole,'super_admin')
  })
  await t.test('chỉ bốn vai trò được cấp tài khoản và sử dụng phiên', async () => {
    assert.deepEqual(ROLES, ['super_admin', 'training', 'department_head','lecturer'])
    const account = new User({ username: 'retired', role: 'training', passwordHash, mustChangePassword: false })
    users.push(account)
    try {
      const cookie = cookieOf(await login(account.username))
      account.role = 'retired_role'
      assert.equal((await login(account.username)).status, 401)
      assert.equal((await call('/auth/me', 'GET', cookie)).status, 401)
      assert.equal((await call('/dashboard', 'GET', cookie)).status, 401)
      const accounts = await (await call('/users', 'GET', admin)).json()
      assert.ok(accounts.every(u => ROLES.includes(u.role)))
      assert.equal((await call('/users', 'POST', admin, { username: 'test', password, role: account.role })).status, 400)
      assert.equal((await call('/users/' + users[1]._id, 'PATCH', admin, { role: account.role })).status, 400)
      assert.equal((await call('/users/' + account._id + '/reset-password', 'POST', admin, { password })).status, 404)
    } finally {
      users.splice(users.indexOf(account), 1)
    }
  })
  await t.test('hồ sơ sinh viên toàn trường cho quản trị và đào tạo, kể cả khi chưa ghi danh', async t => {
    const student = { _id: new mongoose.Types.ObjectId().toString(), code: 'PA00000' }
    t.mock.method(Student, 'findById', id => ({ lean: () => id === student._id ? student : null }))
    const path = '/catalog/students/' + student._id
    assert.equal((await call(path)).status, 401)
    for (const cookie of [admin,cookies.training]) {
      const response = await call(path, 'GET', cookie)
      assert.equal(response.status, 200)
      assert.equal((await response.json())._id, student._id)
    }
    const missing = '/catalog/students/' + new mongoose.Types.ObjectId()
    assert.equal((await call(missing, 'GET', cookies.training)).status, 404)
  })
  await t.test('Liên kết và gỡ mã cũ theo quyền, chặn trùng và vòng liên kết',async t=>{
    const students=['PA00001','PA00002','PA00003'].map(code=>({_id:String(new mongoose.Types.ObjectId()),code,save:async()=>{}}))
    const [a,b,c]=students
    const lookup=s=>({session(){return this},then:resolve=>resolve(s),lean:()=>s})
    t.mock.method(Student,'findById',id=>lookup(students.find(s=>s._id===id)))
    t.mock.method(Student,'findOne',q=>lookup(students.find(s=>s.code===q.code||s._id===q.$and?.[0]._id)))
    const path=s=>'/catalog/students/'+s._id
    const link=(s,code,cookie=admin)=>call(path(s)+'/previous-code','PUT',cookie,{code}).then(r=>r.status)
    const unlink=(s,code)=>call(path(s)+'/previous-code?code='+code,'DELETE',admin).then(r=>r.status)
    for(const cookie of [cookies.lecturer,cookies.department_head]){
      assert.equal(await link(b,a.code,cookie),403)
      assert.equal((await call(path(b)+'/previous-code?code='+a.code,'DELETE',cookie)).status,403)
    }
    assert.equal(await link(b,b.code),400)
    assert.equal(await link(b,'PA00099'),404)
    assert.equal(await link(b,' pa00001 ',cookies.training),204)
    assert.equal(b.previousCode,a.code)
    assert.equal(a.nextCode,b.code)
    assert.equal(await link(c,a.code),409)
    assert.equal(await link(c,b.code),204)
    assert.equal(await link(a,c.code),409)
    t.mock.method(Enrollment,'find',q=>({populate:()=>({lean:()=>q.student.$in.map((id,i)=>({
      student:id,class:{name:'COM1031.01',term:'Fall',schoolYear:'2026-2027',subject:{code:'COM1031',totalSessions:9}},
      attendance:[{date:new Date(),shift:1,status:i===0?'present':'absent'}]
    }))})}))
    const history=async cookie=>(await call(path(c)+'/history','GET',cookie)).json()
    const rows=await history(admin)
    assert.deepEqual(rows.map(r=>r.studentCode),[c.code,b.code,a.code])
    assert.deepEqual(rows.map(r=>r.absences),[0,1,1])
    assert.equal((await history(cookies.lecturer)).length,1)
    assert.equal(await unlink(c,a.code),409)
    assert.equal(await unlink(c,b.code),204)
    assert.equal(c.previousCode,undefined)
    assert.equal(b.nextCode,undefined)
    assert.equal((await history(admin)).length,1)
  })
  await t.test('Ngừng API cũ và không trả trường cũ trong hồ sơ',async t=>{
    const id=String(new mongoose.Types.ObjectId())
    const student={_id:id,code:'PA12345',standing:'reserved',admission:5998,leaveStart:6000,codeHistory:[{}],statusHistory:[{}]}
    t.mock.method(Student,'findById',()=>({lean:()=>student}))
    for(const cookie of [admin,cookies.training]){
      const path='/catalog/students/'+id
      assert.deepEqual(await (await call(path,'GET',cookie)).json(),{_id:id,code:student.code})
      assert.equal((await call('/catalog/standing-alerts','GET',cookie)).status,404)
      assert.equal((await call(path+'/status','PATCH',cookie,{action:'reset'})).status,404)
    }
  })
  await t.test('Chỉ Đào tạo và Cán bộ đào tạo được sửa bảy trạng thái sinh viên',async t=>{
    const student=new Student({code:'PA99001',fullName:'Mẫu'})
    const path='/catalog/students/'+student._id
    t.mock.method(Student,'findById',async()=>student)
    t.mock.method(student,'save',async()=>{await student.validate();return student})
    for(const cookie of [cookies.lecturer,cookies.department_head]){
      assert.equal((await call(path,'PATCH',cookie,{studentStatus:'HL'})).status,403)
      assert.equal((await call('/catalog/students','POST',cookie,{studentStatus:'HL'})).status,403)
    }
    for(const cookie of [admin,cookies.training]){
      for(const studentStatus of ['HDI','HL','TN','THO','CTN','TNG','CHO']){
        const res=await call(path,'PATCH',cookie,{studentStatus})
        assert.equal(res.status,200)
        assert.equal((await res.json()).studentStatus,studentStatus)
      }
      for(const studentStatus of [null,'','OTHER',['HL']])
        assert.equal((await call(path,'PATCH',cookie,{studentStatus})).status,400)
      assert.equal(student.studentStatus,'CHO')
    }
  })
  await t.test('Giới hạn hồ sơ theo lớp dạy và bộ môn',async t=>{
    const id=String(new mongoose.Types.ObjectId())
    const path='/catalog/students/'+id
    t.mock.method(Student,'findOne',filter=>({lean:()=>{
      const [requested,scope]=filter.$and
      assert.equal(requested._id,id)
      assert.deepEqual(scope._id?.$in??scope.$or[0].major.$in,[])
      return null
    }}))
    for(const role of ['lecturer','department_head']){
      assert.equal((await call(path,'GET',cookies[role])).status,404)
      assert.equal((await call(path+'/history','GET',cookies[role])).status,404)
    }
  })
  await t.test('401 cho yêu cầu thiếu phiên, cookie sai và các API nghiệp vụ', async () => {
    for (const path of ['/users', '/settings', '/catalog/students', '/dashboard', '/export', '/warnings', '/auth/me']) {
      assert.equal((await call(path)).status, 401)
    }
    assert.equal((await call('/import/classes', 'POST')).status, 401)
    assert.equal((await call('/auth/me', 'GET', 'session=invalid')).status, 401)
  })
  await t.test('ma trận quyền trên API cho cả bốn vai trò', async () => {
    for (const role of ROLES) {
      const cookie = cookies[role]
      for (const path of ['/dashboard', '/warnings', '/export']) {
        assert.equal((await call(path + '?schoolYear=2026-2027&term=Fall', 'GET', cookie)).status, (['lecturer','department_head'].includes(role) && path!=='/warnings') ? 403 : 200)
      }
      for (const path of ['/users', '/settings']) {
        assert.equal((await call(path, 'GET', cookie)).status, role === 'super_admin' ? 200 : 403)
      }
      // Danh mục giả trả 404 sau khi qua middleware. Import thiếu file trả 400.
      for (const method of ['POST','PATCH','DELETE']) {
        const path = method === 'POST' ? '/catalog/test' : '/catalog/test/id'
        assert.equal((await call(path, method, cookie, {})).status, ['department_head','lecturer'].includes(role) ? 403 : 404)
      }
      for (const commit of [false, true]) {
        assert.equal((await call('/import/classes', 'POST', cookie, { commit })).status, ['department_head','lecturer'].includes(role) ? 403 : 400)
      }
    }
  })
  await t.test('tài khoản tạm, bật/tắt cài đặt, đổi và đặt lại mật khẩu', async () => {
    const response = await call('/users', 'POST', admin, { username: 'temp', password, role: 'training' })
    assert.equal(response.status, 201)
    const { _id } = await response.json()
    const first = await login('temp')
    assert.equal((await first.json()).passwordChangeRequired, true)
    const cookie = cookieOf(first)
    for (const enabled of [true, false, true]) {
      assert.equal((await call('/settings', 'PATCH', admin, { forcePasswordChange: enabled })).status, 200)
      assert.equal((await call('/dashboard?schoolYear=2026-2027&term=Fall', 'GET', cookie)).status, enabled ? 403 : 200)
    }
    const change = newPassword => call('/auth/change-password', 'POST', cookie, { currentPassword: password, newPassword })
    assert.equal((await change(password)).status, 400)
    assert.equal((await change('short')).status, 400)
    const changed = await change('Changed123')
    assert.equal(changed.status, 200)
    assert.equal((await changed.json()).passwordChangeRequired, false)
    assert.equal((await call('/auth/me', 'GET', cookie)).status, 401)
    assert.equal((await call('/users/' + _id + '/reset-password', 'POST', admin, { password })).status, 200)
    assert.equal((await call('/auth/me', 'GET', cookieOf(changed))).status, 401)
    assert.equal((await login('temp', 'Changed123')).status, 401)
    assert.equal((await (await login('temp')).json()).passwordChangeRequired, true)
    const out = await call('/auth/logout', 'POST', cookieOf(await login('temp')))
    assert.equal(out.status, 204)
    assert.match(out.headers.get('set-cookie'), /session=;/)
  })
  await t.test('Giảng viên đăng nhập demo bằng username hoặc email hiện tại, sửa email đồng bộ hồ sơ',async t=>{
    const user=users[3]
    const path='/users/'+user.id
    const teacher={username:'gv01',email:user.email}
    t.mock.method(user,'save',async()=>user)
    t.mock.method(User,'exists',filter=>lookup(filter.$or[0].email==='used@fe.edu.vn'))
    t.mock.method(Teacher,'findOne',()=>lookup(teacher))
    t.mock.method(Teacher,'updateOne',({user:id},update)=>{
      assert.equal(String(id),user.id)
      Object.assign(teacher,update.$set)
    })
    const previous=user.email
    assert.equal((await login(user.username)).status,200)
    const session=cookieOf(await login(previous))
    assert.equal((await call(path,'PATCH',cookies.lecturer,{email:'new@fe.edu.vn'})).status,403)
    for(const email of ['','abc@example.org'])
      assert.equal((await call(path,'PATCH',admin,{email})).status,400)
    assert.equal((await call(path,'PATCH',admin,{email:'used@fe.edu.vn'})).status,409)
    assert.equal(teacher.email,previous)
    assert.equal((await call(path,'PATCH',admin,{email:' NEW@FE.EDU.VN '})).status,200)
    assert.equal(teacher.email,'new@fe.edu.vn')
    assert.equal(teacher.username,'gv01')
    assert.equal((await call('/auth/me','GET',session)).status,401)
    assert.equal((await login(previous)).status,401)
    assert.equal((await login(' New@fe.edu.vn ')).status,200)
    user.username=teacher.username=user.email
    assert.equal((await call(path,'PATCH',admin,{email:previous})).status,200)
    assert.equal(teacher.username,previous)
    assert.equal(user.username,previous)
    assert.equal((await login('new@fe.edu.vn')).status,401)
  })
  await t.test('bảo vệ super admin cuối, áp dụng quyền và khóa ngay với phiên cũ', async () => {
    const adminPath = '/users/' + users[0]._id
    for (const fields of [{ isLocked: true }, { role: 'training' }]) {
      assert.equal((await call(adminPath, 'PATCH', admin, fields)).status, 409)
      // Khôi phục đối tượng RAM như khi hủy giao dịch.
      users[0].set({ isLocked: false, role: 'super_admin' })
    }
    assert.equal((await call(adminPath, 'DELETE', admin)).status, 409)
    const user = users[1]
    t.mock.method(user, 'save', () => user)
    const path = '/users/' + user._id
    assert.equal((await call(path, 'PATCH', admin, { role: 'super_admin' })).status, 200)
    assert.equal((await call('/settings', 'GET', cookies.training)).status, 200)
    assert.equal((await call(path, 'PATCH', admin, { role: 'training' })).status, 200)
    assert.equal((await call('/settings', 'GET', cookies.training)).status, 403)
    assert.equal((await call(path, 'PATCH', admin, { isLocked: true })).status, 200)
    assert.equal((await call('/auth/me', 'GET', cookies.training)).status, 401)
    assert.equal((await login('training')).status, 401)
    assert.equal((await call(path, 'PATCH', admin, { isLocked: false })).status, 200)
    assert.equal((await call('/auth/me', 'GET', cookies.training)).status, 401)
    assert.equal((await login('training')).status, 200)
    t.mock.method(user, 'deleteOne', () => users.splice(users.indexOf(user), 1))
    assert.equal((await call(path, 'DELETE', admin)).status, 204)
    assert.equal((await login('training')).status, 401)
  })
  await t.test('5 lần sai chặn lần tiếp theo cho đúng tài khoản và IP', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await login('temp', 'wrong')).status, 401)
    const blocked = await login(' TEMP ')
    assert.equal(blocked.status, 429)
    assert.ok(Number(blocked.headers.get('retry-after')) > 0)
    assert.equal((await login('super_admin')).status, 200)
  })
})
