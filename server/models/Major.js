import mongoose from 'mongoose'

const majorSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  classPrefixes: [{ type: String, uppercase: true }], // ví dụ ['CN', 'CH']
})

export default mongoose.model('Major', majorSchema)
