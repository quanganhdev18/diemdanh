import mongoose from 'mongoose'

const blockDates = new mongoose.Schema({start:String,end:String},{_id:false})

// Chỉ có một bản ghi cấu hình
const settingSchema = new mongoose.Schema({
  key: { type: String, default: 'system', unique: true },
  accountProvisioning: { type: String, enum: ['super_admin'], default: 'super_admin' },
  periods:[{_id:false,schoolYear:String,term:String,start:String,end:String,current:Boolean,
    block1:blockDates,block2:blockDates}],
  importRevision: { type: Number, default: 0 },
  accountRevision: { type: Number, default: 0 },
  forcePasswordChange: { type: Boolean, default: true },
})

export default mongoose.model('Setting', settingSchema)
