import mongoose from 'mongoose'

export const TERMS = ['Spring', 'Summer', 'Fall']

// Một bản ghi = một lớp học một môn trong một học kỳ
const classSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, uppercase: true, match: /^(WD|DM|GD|CN)\d{5}$/ },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    schoolYear: { type: String, required: true, match: /^\d{4}-\d{4}$/ },
    term: { type: String, enum: TERMS, required: true },
  },
  { timestamps: true },
)

classSchema.index({ code: 1, subject: 1, schoolYear: 1, term: 1 }, { unique: true })

export default mongoose.model('Class', classSchema)
