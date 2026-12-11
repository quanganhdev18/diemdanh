import mongoose from 'mongoose'

const score = { type: Number, min: 0, max: 10, default: null }

const enrollmentSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    // phần tử thứ i là buổi i+1, null = chưa học
    sessions: [{ type: String, enum: ['present', 'absent', 'makeup', null] }],
    componentScore: score,
    examScore: score,
  },
  { timestamps: true },
)

enrollmentSchema.index({ student: 1, class: 1 }, { unique: true })

export default mongoose.model('Enrollment', enrollmentSchema)
