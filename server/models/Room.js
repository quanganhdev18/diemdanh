import mongoose from 'mongoose'

const roomSchema = new mongoose.Schema({
  externalId: Number, // ID phòng
  code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // Tên phòng
  area: { type: String, trim: true }, // Khu Vực
  description: { type: String, trim: true },
})

roomSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Room', roomSchema)
