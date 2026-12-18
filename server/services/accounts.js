import Teacher from '../models/Teacher.js'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import Setting from '../models/Setting.js'
import User from '../models/User.js'
import { httpError } from './errors.js'

export function publicUser({ _id, googleEnabled, access, email, username, fullName, role, isLocked, mustChangePassword, lastLoginAt }) {
  return { _id, googleEnabled, access, email, username, fullName, role, isLocked, mustChangePassword, lastLoginAt }
}

export function hashPassword(value) {
  if (typeof value !== 'string' || [...value].length < 8 || !/[A-Z]/.test(value) ||
      !/[a-z]/.test(value) || !/[0-9]/.test(value) || bcrypt.truncates(value)) {
    throw httpError(400, 'Mật khẩu cần ít nhất 8 ký tự, có chữ hoa, chữ thường, chữ số và tối đa 72 byte')
  }
  return bcrypt.hash(value, 12)
}

export async function initializeAccounts() {
  await Promise.all([User.init(), Setting.init(),Teacher.init()])
  // Bind old unlinked profiles once. Renaming either account never changes an existing link.
  for(const user of await User.find({role:'lecturer'}).select('username').lean()){
    if(!await Teacher.exists({user:user._id})){
      await Teacher.updateOne({username:user.username,user:{$exists:false}},{$set:{user:user._id}})
    }
  }
  await Setting.updateOne({ key: 'system' }, { $setOnInsert: { key: 'system' } }, { upsert: true })
}

// Cùng ghi một bản cấu hình để các giao dịch quản trị đồng thời được xét lần lượt.
export function accountTransaction(work) {
  return mongoose.connection.transaction(async session => {
    await Setting.updateOne({ key: 'system' }, { $inc: { accountRevision: 1 } }, { session })
    return work(session)
  })
}

export async function forceChangeEnabled() {
  const setting = await Setting.findOne({ key: 'system' })
  return setting?.forcePasswordChange ?? true
}
