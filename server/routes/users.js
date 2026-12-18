import {randomBytes} from 'node:crypto'
import {schoolEmail} from '../services/lecturers.js'
import { Router } from 'express'
import Teacher from '../models/Teacher.js'
import Department from '../models/Department.js'
import User, { ROLES } from '../models/User.js'
import { accountTransaction, hashPassword, publicUser } from '../services/accounts.js'
import { httpError } from '../services/errors.js'

const router = Router()

function accountFields(body) {
  const fields = {}
  for (const key of ['googleEnabled','email','username', 'fullName', 'role', 'isLocked']) {
    if (!Object.hasOwn(body, key)) continue
    const value = body[key]
    if (['isLocked','googleEnabled'].includes(key) ? typeof value !== 'boolean' : typeof value !== 'string') {
      throw httpError(400, 'Thông tin tài khoản không hợp lệ')
    }
    fields[key] = value
  }
  if(fields.email)fields.email=schoolEmail(fields.email)
  else delete fields.email
  if ('role' in fields && !ROLES.includes(fields.role)) throw httpError(400, 'Vai trò không hợp lệ')
  return fields
}

function requireGoogleEmail(email) {
  if (!email?.endsWith('@fpt.edu.vn')) throw httpError(400,'Cần email @fpt.edu.vn')
}
router.get('/', async (req, res) => {
  res.json((await User.find({role:{$in:ROLES}}).sort({username:1})).map(publicUser))
})
router.post('/', async (req, res) => {
  const fields = accountFields(req.body ?? {})
  if (req.app.locals.googleOnly) {
    fields.googleEnabled = true
    fields.username = fields.email
  }
  if (fields.googleEnabled) requireGoogleEmail(fields.email)
  const passwordHash = await hashPassword(req.app.locals.googleOnly ? 'Aa1'+randomBytes(24).toString('hex') : req.body?.password)
  if(fields.role!=='lecturer')return res.status(201).json(publicUser(await User.create({...fields,passwordHash})))
  throw httpError(400,'Tạo tài khoản tại mục Giảng viên')
})

async function modifyAccount(req, remove) {
  const fields = remove ? {} : accountFields(req.body ?? {})
  return accountTransaction(async session => {
    const actor = await User.findById(req.user._id).session(session)
    if (!actor || actor.isLocked || actor.sessionVersion !== req.user.sessionVersion) throw httpError(401, 'Cần đăng nhập')
    if (actor.role !== 'super_admin') throw httpError(403, 'Không đủ quyền')
    const user = await User.findById(req.params.id).session(session)
    if (!user || !ROLES.includes(user.role)) throw httpError(404, 'Không tìm thấy tài khoản')
    if (!remove && (fields.googleEnabled ?? user.googleEnabled)) requireGoogleEmail(fields.email ?? user.email)
    if(!remove && fields.role==='lecturer' && user.role!=='lecturer')
      throw httpError(409,'Tạo tài khoản tại mục Giảng viên')
    const lecturer=!remove && user.role==='lecturer'
    if(lecturer && 'username' in fields && fields.username!==user.username)
      throw httpError(400,'Giảng viên đăng nhập bằng email')
    if(lecturer && Object.hasOwn(req.body??{},'email') && !fields.email)
      throw httpError(400,'Nhập email giảng viên')
    const emailChanged=lecturer && fields.email && fields.email!==user.email
    if(emailChanged){
      if(await User.exists({_id:{$ne:user._id},$or:[{email:fields.email},{username:fields.email}]}).session(session))
        throw httpError(409,'Email đã có tài khoản')
      if(user.username.includes('@'))fields.username=fields.email
    }
    if(remove||(fields.role && fields.role!==user.role)){
      if(['lecturer','department_head'].includes(user.role)&&await Department.exists({$or:[{head:user._id},{lecturers:user._id}]}).session(session))
        throw httpError(409,'Cần bỏ phân công bộ môn trước')
      if(user.role==='lecturer')await Teacher.updateOne({user:user._id},{$unset:{user:1}},{session})
    }
    if(lecturer && (!fields.role||fields.role==='lecturer') && (fields.email||fields.fullName)){
      const profile={}
      if(fields.fullName)profile.fullName=fields.fullName
      if(fields.email)profile.email=fields.email
      if(emailChanged){
        const teacher=await Teacher.findOne({user:user._id}).session(session)
        if(!teacher)throw httpError(409,'Không tìm thấy hồ sơ giảng viên liên kết')
        // Keep short instructor codes used by Excel imports.
        if(teacher.username.includes('@'))profile.username=fields.email
      }
      await Teacher.updateOne({user:user._id},{$set:profile},{session})
    }
    const wasActiveAdmin = user.role === 'super_admin' && !user.isLocked
    user.set(fields)
    const googleOnly = req.app.locals.googleOnly
    if (wasActiveAdmin && (remove || user.role !== 'super_admin' || user.isLocked || (googleOnly && !user.googleEnabled))) {
      const other = await User.exists({ ...(googleOnly ? {googleEnabled:true} : {}), _id: { $ne: user._id }, role: 'super_admin', isLocked: { $ne: true } }).session(session)
      if (!other) throw httpError(409, 'Cần giữ ít nhất một Đào tạo đang hoạt động')
    }
    if (remove) return user.deleteOne({ session })
    if (user.isModified('email') || user.isModified('googleEnabled') || user.isModified('isLocked')) user.$inc('sessionVersion', 1)
    return publicUser(await user.save({ session }))
  })
}
router.patch('/:id', async (req, res) => res.json(await modifyAccount(req, false)))
router.delete('/:id', async (req, res) => {
  await modifyAccount(req, true)
  res.status(204).end()
})
router.post('/:id/reset-password', async (req, res) => {
  const passwordHash = await hashPassword(req.body?.password)
  const user = await User.findOneAndUpdate({ _id: req.params.id, role: { $in: ROLES } },
    { $set: { passwordHash, mustChangePassword: true }, $inc: { sessionVersion: 1 } }, { returnDocument: 'after' })
  if (!user || !ROLES.includes(user.role)) throw httpError(404, 'Không tìm thấy tài khoản')
  res.json(publicUser(user))
})
export default router
