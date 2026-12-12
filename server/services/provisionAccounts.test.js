import { test } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Setting from '../models/Setting.js'
import { provisionAccounts } from './provisionAccounts.js'

test('tạo đúng ba tài khoản, giữ mật khẩu khi chạy lại', async t => {
  const docs = new Map()
  t.mock.method(mongoose.connection, 'transaction', work => work(null))
  t.mock.method(Setting, 'updateOne', async () => ({}))
  t.mock.method(User, 'findOne', ({ username }) => ({ session: () => docs.get(username) }))
  t.mock.method(User, 'create', async ([doc]) => docs.set(doc.username,doc))
  const created = await provisionAccounts()
  assert.deepEqual([...docs.values()].map(d=>[d.username,d.role]),[
    ['superadmin','super_admin'],['quanlydaotao','training'],['truongbomon','department_head'],
  ])
  assert.equal(new Set(created.map(c=>c.password)).size,3)
  for (const {username,password} of created) {
    assert.ok(await bcrypt.compare(password,docs.get(username).passwordHash))
    assert.equal(docs.get(username).mustChangePassword,true)
  }
  const before = structuredClone(docs)
  assert.deepEqual(await provisionAccounts(),[])
  assert.deepEqual(docs,before)
  docs.get('truongbomon').role = 'training'
  await assert.rejects(provisionAccounts(),/vai trò khác/)
})
