import { googleVerifier } from '../services/google.js'
import {checkAccess} from '../services/lecturers.js'
import { Router } from 'express'
import bcrypt from 'bcryptjs'
import User, { ROLES } from '../models/User.js'
import { authenticate, issueCookie } from '../middleware/auth.js'
import { forceChangeEnabled, hashPassword, publicUser } from '../services/accounts.js'
import { httpError } from '../services/errors.js'

const windowMs = 15 * 60_000

async function profile(user, google = false) {
  return { ...publicUser(user), passwordChangeRequired: !google && user.mustChangePassword && (user.role==='lecturer'||await forceChangeEnabled()) }
}

export default function auth(clientId) {
  const router = Router()
  const attempts = new Map()
  const verifyGoogle = googleVerifier(clientId)
  router.get('/methods', (req,res) => res.set('Cache-Control','no-store').json({
    password: !req.app.locals.googleOnly, clientId: clientId || null
  }))
  router.post('/google', async (req,res) => {
    if (!clientId) throw httpError(503, 'Chưa cấu hình Google')
    if (!req.is('application/json')) throw httpError(400, 'Cần dữ liệu JSON')
    const email = await verifyGoogle(req.body?.credential)
    const filter = { email, googleEnabled: true, isLocked: { $ne: true }, role: { $in: ROLES } }
    const account = await User.findOne(filter)
    if (!account) throw httpError(403, 'Tài khoản chưa được cấp quyền hoặc đã khóa')
    await checkAccess(account)
    const user = await User.findOneAndUpdate({ ...filter, _id: account._id, role: account.role, sessionVersion: account.sessionVersion },
      { $set: { lastLoginAt: new Date() } }, { returnDocument: 'after' })
    if (!user) throw httpError(401, 'Cần đăng nhập lại')
    user.access = account.access
    issueCookie(req, res, user, email)
    res.json(await profile(user, true))
  })
  router.post('/login', async (req, res) => {
    if (req.app.locals.googleOnly) throw httpError(403, 'Chỉ đăng nhập bằng Google')
    const { username, password } = req.body ?? {}
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string') {
      throw httpError(400, 'Thiếu tài khoản hoặc mật khẩu')
    }
    const name = username.trim().toLowerCase()
    const key = JSON.stringify([req.ip, name])
    const now = Date.now()
    const entry = attempts.get(key) ?? { failures: [], pending: 0, until: 0 }
    entry.failures = entry.failures.filter(time => time > now - windowMs)
    if (entry.until > now || entry.pending + entry.failures.length >= 5) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((entry.until - now) / 1000))))
      throw httpError(429, 'Tạm giới hạn đăng nhập')
    }
    attempts.set(key, entry)
    entry.pending++
    try {
      const login = { username:name }
      let account = await User.findOne(login).select('+passwordHash')
      if(!account && name.includes('@')){
        account = await User.findOne({email:name,role:'lecturer'}).select('+passwordHash')
      }
      if (!account || !ROLES.includes(account.role) || account.isLocked || bcrypt.truncates(password) || !await bcrypt.compare(password, account.passwordHash)) {
        const time = Date.now()
        entry.failures.push(time)
        if (entry.failures.length >= 5) entry.until = time + windowMs
        clearTimeout(entry.timer)
        entry.timer = setTimeout(() => {
          if (!entry.pending && attempts.get(key) === entry) attempts.delete(key)
        }, windowMs).unref()
        throw httpError(401, 'Sai tài khoản hoặc mật khẩu')
      }
      await checkAccess(account)
      const user = await User.findOneAndUpdate(
        { _id: account._id, role: { $in: [account.role] },
          ...(account.username===name?{username:name}:{email:name}), isLocked: { $ne: true }, passwordHash: account.passwordHash },
        { $set: { lastLoginAt: new Date() } }, { returnDocument: 'after' })
      if (!user) throw httpError(401, 'Cần đăng nhập lại')
      user.access=account.access
      entry.failures = []
      const body = await profile(user)
      issueCookie(req, res, user)
      res.json(body)
    } finally {
      entry.pending--
      if (!entry.pending && !entry.failures.length) attempts.delete(key)
    }
  })
  router.use(authenticate)
  router.get('/me', async (req, res) => res.json(await profile(req.user, req.google)))
  router.post('/logout', (req, res) => res.clearCookie('session', req.app.locals.cookieOptions).status(204).end())
  router.post('/change-password', async (req, res) => {
    if (req.google) throw httpError(403, 'Phiên đăng nhập Google')
    const { currentPassword, newPassword } = req.body ?? {}
    const user = await User.findById(req.user._id).select('+passwordHash')
    if (!user || user.isLocked || user.sessionVersion !== req.user.sessionVersion ||
        typeof currentPassword !== 'string' || bcrypt.truncates(currentPassword) ||
        !await bcrypt.compare(currentPassword, user.passwordHash)) throw httpError(401, 'Sai mật khẩu hiện tại')
    if (currentPassword === newPassword) throw httpError(400, 'Mật khẩu mới cần khác mật khẩu hiện tại')
    const passwordHash = await hashPassword(newPassword)
    const updated = await User.findOneAndUpdate({ _id: user._id, passwordHash: user.passwordHash, role: { $in: ROLES }, isLocked: { $ne: true } },
      { $set: { passwordHash, mustChangePassword: false }, $inc: { sessionVersion: 1 } }, { returnDocument: 'after' })
    if (!updated) throw httpError(401, 'Cần đăng nhập lại')
    updated.access=req.user.access
    issueCookie(req, res, updated)
    res.json(await profile(updated))
  })
  return router
}
