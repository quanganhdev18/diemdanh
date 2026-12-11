import mongoose from 'mongoose'
import { connectDb } from '../config/db.js'
import { initializeAccounts, accountTransaction, hashPassword } from '../services/accounts.js'
import User from '../models/User.js'

try {
  const username = process.env.ADMIN_USERNAME?.trim()
  if (!username || !process.env.ADMIN_PASSWORD) throw new Error('Thiếu ADMIN_USERNAME hoặc ADMIN_PASSWORD')
  const passwordHash = await hashPassword(process.env.ADMIN_PASSWORD)
  await connectDb()
  await initializeAccounts()
  const created = await accountTransaction(async session => {
    if (await User.exists({ role: 'super_admin' }).session(session)) return false
    await User.create([{ username, passwordHash, role: 'super_admin' }], { session })
    return true
  })
  console.log(created ? 'Đã tạo super admin đầu tiên' : 'Super admin đã tồn tại')
} catch (error) {
  console.error(error.code === 11000 ? 'Tên tài khoản đã tồn tại' :
    error.name === 'Error' ? error.message : 'Không thể khởi tạo tài khoản')
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
