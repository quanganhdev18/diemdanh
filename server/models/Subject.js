import mongoose from 'mongoose'

export const MAJORS = ['WD', 'DM', 'GD', 'CN']

const subjectSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    major: { type: String, enum: MAJORS, required: true },
    totalSessions: { type: Number, enum: [9, 18], required: true },
  },
  { timestamps: true },
)

export default mongoose.model('Subject', subjectSchema)
