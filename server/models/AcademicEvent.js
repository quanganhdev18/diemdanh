import mongoose from 'mongoose'
const { Schema } = mongoose
const image = new Schema({ data: Buffer, type: String }, { _id: false })
const schema = new Schema({
  name: { type: String, trim: true, required: true },
  createdByRole: { type: String, enum: ['training', 'super_admin'], required: true, immutable: true },
  assignee: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  photo: { type: image, select: false },
  photoUpdatedAt: Date,
  folders: [{ name: { type: String, required: true, maxlength: 120 } }],
  galleryRevision: { type: Number, select: false },
}, { timestamps: true })
export default mongoose.model('AcademicEvent', schema)
