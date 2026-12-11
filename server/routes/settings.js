import { Router } from 'express'
import Setting from '../models/Setting.js'
import { forceChangeEnabled } from '../services/accounts.js'
import { httpError } from '../services/errors.js'

const router = Router()
router.get('/', async (req, res) => res.json({ forcePasswordChange: await forceChangeEnabled() }))
router.patch('/', async (req, res) => {
  const forcePasswordChange = req.body?.forcePasswordChange
  if (typeof forcePasswordChange !== 'boolean') throw httpError(400, 'Cài đặt phải là true hoặc false')
  await Setting.updateOne({ key: 'system' }, { $set: { forcePasswordChange } })
  res.json({ forcePasswordChange })
})
export default router
