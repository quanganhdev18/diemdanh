import mongoose from 'mongoose'
import { connectDb } from '../config/db.js'
import { initializeAccounts } from '../services/accounts.js'
import { provisionAccounts } from '../services/provisionAccounts.js'

try {
  await connectDb()
  await initializeAccounts()
  const created = await provisionAccounts()
  for (const {username,password} of created) console.log(username + '  ' + password)
  if (!created.length) console.log('Ba tài khoản đã tồn tại.')
} catch (err) {
  console.error(err.message.startsWith('Tên đăng nhập đã thuộc') ? err.message : 'Không thể tạo tài khoản. Kiểm tra kết nối MongoDB và quyền ghi.')
  process.exitCode = 1
} finally { await mongoose.disconnect() }
