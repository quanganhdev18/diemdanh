import { fileURLToPath } from 'node:url'
import assignments, { eventAccess } from './routes/assignments.js'
import { departmentScope } from './services/departmentScope.js'
import academic from './routes/academic.js'
import express from 'express'
import cookieParser from 'cookie-parser'
import { authenticate, requireChangedPassword } from './middleware/auth.js'
import { allowRoles } from './middleware/role.js'
import auth from './routes/auth.js'
import users from './routes/users.js'
import settings from './routes/settings.js'
import catalog from './routes/catalog.js'
import dashboard from './routes/dashboard.js'
import exportRoute from './routes/export.js'
import importRoute from './routes/import.js'
import warnings from './routes/warnings.js'

export function createApp({ mode = process.env.AUTH_MODE ?? "demo", clientId = process.env.GOOGLE_CLIENT_ID?.trim(), secret = process.env.JWT_SECRET, secure = process.env.NODE_ENV === 'production' } = {}) {
  if (!secret) throw new Error('Thiếu JWT_SECRET')
  const app = express()
  if (!['demo','google'].includes(mode) || (mode === 'google' && !clientId)) throw Error('Kiểm tra AUTH_MODE và GOOGLE_CLIENT_ID')
  app.locals.googleOnly = mode === 'google'
  app.locals.clientId = clientId
  app.locals.secret = secret
  app.locals.cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/' }
  app.use(express.json(), cookieParser())
  app.get('/api/health', (req, res) => res.json({ ok: true }))
  app.use('/api/auth', auth(clientId))
  app.use('/api', authenticate, requireChangedPassword)
  app.use('/api', eventAccess)
  app.use('/api', assignments)
  const managers = allowRoles('super_admin','training')
  app.use(['/api/options','/api/records','/api/catalog','/api/warnings'],async (req,res,next)=>{
    req.scope = await departmentScope(req.user,req.query,req.path.toLowerCase()==='/' && req.baseUrl.toLowerCase()==='/api/options')
    next()
  })
  app.use('/api', academic)
  app.use('/api/catalog', catalog)
  app.use('/api/warnings', allowRoles('super_admin','training','department_head','lecturer'), warnings)
  app.use('/api', managers)
  const admin = allowRoles('super_admin')
  app.use('/api/users', admin, users)
  app.use('/api/settings', admin, settings)
  app.use('/api/import', allowRoles('super_admin', 'training'), importRoute)
  app.use('/api/dashboard', dashboard)
  app.use('/api/export', exportRoute)

  app.use('/api', (req, res) => res.status(404).json({ error: 'Không tìm thấy API' }))
  if (process.env.NODE_ENV === 'production') {
    const dist = fileURLToPath(new URL('../client/dist/', import.meta.url))
    app.use(express.static(dist))
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }))
  }

  app.use((err, req, res, next) => {
    if (err.code === 11000) return res.status(409).json({ error: 'Dữ liệu đã tồn tại' })
    const clientError = ['ValidationError', 'CastError', 'MulterError'].includes(err.name)
    const status = err.status ?? (clientError ? 400 : 500)
    if (status === 500) console.error(err.name, err.code)
    res.status(status).json({ error: status === 500 ? 'Lỗi máy chủ' : err.message })
  })
  return app
}
