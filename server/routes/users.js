import { Router } from 'express'
import Teacher from '../models/Teacher.js'
import Department from '../models/Department.js'
import User, { ROLES } from '../models/User.js'
import { accountTransaction, hashPassword, publicUser } from '../services/accounts.js'
import { httpError } from '../services/errors.js'

const router = Router()

function accountFields(body) {
  const fields = {}
  for (const key of ['username', 'fullName', 'role', 'isLocked']) {
    if (!Object.hasOwn(body, key)) continue
    const value = body[key]
    if (key === 'isLocked' ? typeof value !== 'boolean' : typeof value !== 'string') {
      throw httpError(400, 'Thông tin tài khoản không hợp lệ')
    }
    fields[key] = value
  }
  if ('role' in fields && !ROLES.includes(fields.role)) throw httpError(400, 'Vai trò không hợp lệ')
  return fields
}

router.get('/', async (req, res) => res.json((await User.find({ role: { $in: ROLES } }).sort({ username: 1 })).map(publicUser)))
router.post('/', async (req, res) => {
  const fields = accountFields(req.body ?? {})
  const passwordHash = await hashPassword(req.body?.password)
  if(fields.role!=='lecturer')return res.status(201).json(publicUser(await User.create({...fields,passwordHash})))
  const result=await accountTransaction(async session=>{
    const [user]=await User.create([{...fields,passwordHash}],{session})
    const filter=req.body.teacher?{_id:req.body.teacher}:{username:user.username}
    const teacher=await Teacher.findOneAndUpdate({...filter,user:{$exists:false}},
      {$set:{user:user._id},$setOnInsert:{fullName:user.fullName}},
      {session,upsert:!req.body.teacher,returnDocument:'after'})
    if(!teacher)throw httpError(409,'Hồ sơ đã liên kết hoặc không tồn tại')
    return publicUser(user)
  })
  res.status(201).json(result)
})

async function modifyAccount(req, remove) {
  const fields = remove ? {} : accountFields(req.body ?? {})
  return accountTransaction(async session => {
    const actor = await User.findById(req.user._id).session(session)
    if (!actor || actor.isLocked || actor.sessionVersion !== req.user.sessionVersion) throw httpError(401, 'Cần đăng nhập')
    if (actor.role !== 'super_admin') throw httpError(403, 'Không đủ quyền')
    const user = await User.findById(req.params.id).session(session)
    if (!user || !ROLES.includes(user.role)) throw httpError(404, 'Không tìm thấy tài khoản')
    if(remove||(fields.role && fields.role!==user.role)){
      if(['lecturer','department_head'].includes(user.role)&&await Department.exists({$or:[{head:user._id},{lecturers:user._id}]}).session(session))
        throw httpError(409,'Cần bỏ phân công ngành trước')
      if(user.role==='lecturer')await Teacher.updateOne({user:user._id},{$unset:{user:1}},{session})
    }
    if(!remove && fields.role==='lecturer' && (req.body.teacher||user.role!=='lecturer')){
      const target=req.body.teacher?{_id:req.body.teacher}:{username:fields.username||user.username}
      const teacher=await Teacher.findOneAndUpdate({...target,$or:[{user:{$exists:false}},{user:user._id}]},{$set:{user:user._id}},
        {session,upsert:!req.body.teacher,returnDocument:'after'})
      if(!teacher)throw httpError(409,'Không liên kết được hồ sơ')
    }
    const wasActiveAdmin = user.role === 'super_admin' && !user.isLocked
    user.set(fields)
    if (wasActiveAdmin && (remove || user.role !== 'super_admin' || user.isLocked)) {
      const other = await User.exists({ _id: { $ne: user._id }, role: 'super_admin', isLocked: { $ne: true } }).session(session)
      if (!other) throw httpError(409, 'Cần giữ ít nhất một super admin đang hoạt động')
    }
    if (remove) return user.deleteOne({ session })
    if (user.isModified('isLocked')) user.$inc('sessionVersion', 1)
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
