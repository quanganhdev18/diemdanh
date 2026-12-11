import mongoose from 'mongoose'

const studentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, match: /^PA\d{5}$/ },
    fullName: { type: String, required: true, trim: true },
  },
  { timestamps: true },
)

export default mongoose.model('Student', studentSchema)
