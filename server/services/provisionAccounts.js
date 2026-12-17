import { randomBytes } from 'node:crypto'
import User from '../models/User.js'
import { accountTransaction, hashPassword } from './accounts.js'

const accounts = [
  ['superadmin', 'super_admin'], ['quanlydaotao', 'training'], ['truongbomon', 'department_head'],
]
export function provisionAccounts() {
  return accountTransaction(session => ensureAccounts(session))
}

export async function ensureAccounts(session, additional = [], demoPassword) {
  const credentials = []
  for (const [username,role] of [...accounts,...additional]) {
    const existing = await User.findOne({ username }).session(session)
    if (existing) {
      if (existing.role !== role) throw new Error('Tên đăng nhập đã thuộc vai trò khác: ' + username)
      continue
    }
    const password = demoPassword || randomBytes(20).toString('base64url') + 'aA1'
    const passwordHash = await hashPassword(password)
    await User.create([{ username, role, passwordHash, ...((demoPassword||role==='lecturer')?{email:username+'@fpt.edu.vn'}:{}), mustChangePassword:!demoPassword }], { session })
    credentials.push({ username,password,login:role==='lecturer'?username+'@fpt.edu.vn':username })
  }
  return credentials
}
