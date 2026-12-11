import mongoose from 'mongoose'

// Lớp sinh viên theo khóa, ví dụ SD22301
const studentGroupSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z]{2}\d{5}$/ },
    major: { type: mongoose.Schema.Types.ObjectId, ref: 'Major' },
    cohort: { type: String, trim: true }, // Khóa
  },
  { timestamps: true },
)

export default mongoose.model('StudentGroup', studentGroupSchema)
