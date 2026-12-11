import mongoose from 'mongoose'

const teacherSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  fullName: { type: String, trim: true },
})

export default mongoose.model('Teacher', teacherSchema)
