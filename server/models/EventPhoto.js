import mongoose from 'mongoose'

const { Schema } = mongoose
const schema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'AcademicEvent', required: true },
  folder: { type: Schema.Types.ObjectId, default: null },
  name: { type: String, required: true, maxlength: 120 },
  type: { type: String, required: true, enum: ['image/png','image/jpeg'] },
  data: { type: Buffer, required: true, select: false },
}, { timestamps: true })
schema.index({ event: 1, folder: 1 })
export default mongoose.model('EventPhoto', schema)
