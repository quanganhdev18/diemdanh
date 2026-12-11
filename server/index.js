import express from 'express'
import { connectDb } from './config/db.js'
import { demoGate } from './middleware/demoGate.js'
import catalog from './routes/catalog.js'
import dashboard from './routes/dashboard.js'
import exportRoute from './routes/export.js'
import importRoute from './routes/import.js'
import warnings from './routes/warnings.js'

const app = express()
app.use(express.json())
app.get('/api/health', (req, res) => res.json({ ok: true }))
app.use(demoGate())

app.use('/api/catalog', catalog)
app.use('/api/import', importRoute)
app.use('/api/dashboard', dashboard)
app.use('/api/warnings', warnings)
app.use('/api/export', exportRoute)

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ error: 'Dữ liệu đã tồn tại' })
  const clientError = ['ValidationError', 'CastError', 'MulterError'].includes(err.name)
  const status = err.status ?? (clientError ? 400 : 500)
  if (status === 500) console.error(err)
  res.status(status).json({ error: status === 500 ? 'Lỗi máy chủ' : err.message })
})

await connectDb()
const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Server: http://localhost:${port}`))
