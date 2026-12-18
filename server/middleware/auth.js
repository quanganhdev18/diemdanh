import {checkAccess} from '../services/lecturers.js'
import jwt from 'jsonwebtoken'
import User, { ROLES } from '../models/User.js'
import { forceChangeEnabled } from '../services/accounts.js'
import { httpError } from '../services/errors.js'

export function issueCookie(req, res, user, googleEmail) {
  const token = jwt.sign({ googleEmail, version: user.sessionVersion ?? 0 }, req.app.locals.secret,
    { algorithm: 'HS256', subject: String(user._id), expiresIn: '8h' })
  res.cookie('session', token, { ...req.app.locals.cookieOptions, maxAge: 8 * 3600_000 })
}

export async function authenticate(req, res, next) {
  let claims
  try {
    claims = jwt.verify(req.cookies.session, req.app.locals.secret, { algorithms: ['HS256'] })
  } catch {
    throw httpError(401, 'Cần đăng nhập')
  }
  if (req.app.locals.googleOnly && !claims.googleEmail) throw httpError(401, 'Cần đăng nhập Google')
  const user = await User.findById(claims.sub)
  if (!user || !ROLES.includes(user.role) || user.isLocked || claims.version !== (user.sessionVersion ?? 0)) throw httpError(401, 'Cần đăng nhập')
  if (claims.googleEmail && (user.email !== claims.googleEmail || !user.googleEnabled)) throw httpError(401, 'Cần đăng nhập')
  req.google = Boolean(claims.googleEmail)
  if(req.path!=='/logout')await checkAccess(user)
  req.user = user
  next()
}

export async function requireChangedPassword(req, res, next) {
  if (!req.google && req.user.mustChangePassword && (req.user.role==='lecturer'||await forceChangeEnabled())) throw httpError(403, 'Cần đổi mật khẩu')
  next()
}
