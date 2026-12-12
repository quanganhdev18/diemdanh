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
import Student from '../models/Student.js'
import Subject from '../models/Subject.js'
import StudentGroup from '../models/StudentGroup.js'
import { createApp } from '../app.js'

// Chạy HTTP, middleware, JWT, bcrypt thật. Thay lớp lưu trữ bằng dữ liệu trong RAM.
test('API đăng nhập và phân quyền', async t => {
  const password = 'Temporary123'
  const passwordHash = await bcrypt.hash(password, 4)
  const users = ROLES.map(role => new User({ username: role, role, passwordHash, mustChangePassword: false }))
  const setting = { forcePasswordChange: true }
  const byId = id => users.find(user => String(user._id) === String(id))
  const lookup = user => ({
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
    select: () => user,
    session: () => user,
  })
  t.mock.method(User, 'findOne', ({ username }) => lookup(users.find(u => u.username === username)))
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

  for (const model of [Department,Subject,StudentGroup,CourseClass,Enrollment]) t.mock.method(model,'distinct',async () => [])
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
    const res = await login(role)
    assert.equal(res.status, 200)
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Max-Age=28800']) assert.ok(res.headers.get('set-cookie').includes(flag))
    assert.equal((await res.json()).passwordHash, undefined)
    cookies[role] = cookieOf(res)
  }
  const admin = cookies.super_admin
  await t.test('quyền xem và hoàn tác lịch sử import', async () => {
    assert.equal((await call('/import/history', 'GET', cookies.department_head)).status, 403)
    assert.equal((await call('/import/history/id/undo', 'POST', cookies.training, {})).status, 403)
    assert.equal((await call('/import/history?uploadedDate=2026-02-30', 'GET', admin)).status, 400)
  })
  await t.test('trưởng bộ môn chỉ đọc hồ sơ và sự kiện trong phạm vi được giao', async t => {
    const cookie = cookies.department_head
    const own = new mongoose.Types.ObjectId().toString()
    const other = new mongoose.Types.ObjectId().toString()
    const caller = users.find(u => u.role === 'department_head')
    t.mock.method(Department, 'distinct', async (field, filter) => {
      assert.equal(String(filter.head), String(caller._id))
      return [own]
    })
    t.mock.method(Subject, 'distinct', async (_,filter) => {
      assert.deepEqual(filter.major.$in, [own])
      return [own]
    })
    t.mock.method(CourseClass, 'distinct', async (_,filter) => {
      assert.deepEqual(filter.subject.$in, [own])
      return [own]
    })
    t.mock.method(Enrollment, 'distinct', async (_,filter) => {
      assert.deepEqual(filter.class.$in, [own])
      return [own]
    })
    t.mock.method(Student, 'findOne', filter => ({ lean: () => {
      assert.deepEqual(filter.$or[1]._id.$in,[own])
      return filter._id === own ? { _id: own } : null
    } }))
    for (const [id,status] of [[own,200],[other,404]]) {
      assert.equal((await call('/catalog/students/'+id,'GET',cookie)).status,status)
    }
    t.mock.method(AcademicEvent, 'find', filter => {
      assert.equal(String(filter.assignee),String(caller._id))
      return { sort: () => ({ lean: () => [] }) }
    })
    assert.equal((await call('/events','GET',cookie)).status,200)
    assert.equal((await call('/events','POST',cookie,{})).status,403)
    assert.equal((await call('/departments','POST',cookie,{})).status,403)
    assert.equal((await call('/departments','POST',cookies.training,{})).status,403)
    t.mock.method(AcademicEvent, 'updateOne', async filter => {
      assert.equal(String(filter.assignee),String(caller._id))
      return { matchedCount: filter._id === own ? 1 : 0 }
    })
    for (const [id,status] of [[own,204],[other,404]]) {
      const payload = new FormData()
      payload.set('photo',new Blob([Buffer.from('89504e470d0a1a0a','hex')]),'test.png')
      const response = await fetch(url+'/events/'+id+'/photo',{ method:'PUT',headers:{ cookie },body:payload })
      assert.equal(response.status,status)
    }
  })
  await t.test('chỉ ba vai trò được cấp tài khoản và sử dụng phiên', async () => {
    assert.deepEqual(ROLES, ['super_admin', 'training', 'department_head'])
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
      assert.deepEqual(await response.json(), student)
    }
    const missing = '/catalog/students/' + new mongoose.Types.ObjectId()
    assert.equal((await call(missing, 'GET', cookies.training)).status, 404)
  })
  await t.test('401 cho yêu cầu thiếu phiên, cookie sai và các API nghiệp vụ', async () => {
    for (const path of ['/users', '/settings', '/catalog/students', '/dashboard', '/export', '/warnings', '/auth/me']) {
      assert.equal((await call(path)).status, 401)
    }
    assert.equal((await call('/import/classes', 'POST')).status, 401)
    assert.equal((await call('/auth/me', 'GET', 'session=invalid')).status, 401)
  })
  await t.test('ma trận quyền trên API cho cả ba vai trò', async () => {
    for (const role of ROLES) {
      const cookie = cookies[role]
      for (const path of ['/dashboard', '/warnings', '/export']) {
        assert.equal((await call(path + '?schoolYear=2026-2027&term=Fall', 'GET', cookie)).status, 200)
      }
      for (const path of ['/users', '/settings']) {
        assert.equal((await call(path, 'GET', cookie)).status, role === 'super_admin' ? 200 : 403)
      }
      // Danh mục giả trả 404 sau khi qua middleware. Import thiếu file trả 400.
      for (const method of ['POST','PATCH','DELETE']) {
        const path = method === 'POST' ? '/catalog/test' : '/catalog/test/id'
        assert.equal((await call(path, method, cookie, {})).status, role === 'department_head' ? 403 : 404)
      }
      for (const commit of [false, true]) {
        assert.equal((await call('/import/classes', 'POST', cookie, { commit })).status, role === 'department_head' ? 403 : 400)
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
