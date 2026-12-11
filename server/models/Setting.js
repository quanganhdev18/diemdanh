import mongoose from 'mongoose'

// Chỉ có một bản ghi cấu hình
const settingSchema = new mongoose.Schema({
  key: { type: String, default: 'system', unique: true },
  accountProvisioning: { type: String, enum: ['super_admin'], default: 'super_admin' },
  forcePasswordChange: { type: Boolean, default: true },
})

export default mongoose.model('Setting', settingSchema)
