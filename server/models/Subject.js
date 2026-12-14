import mongoose from 'mongoose'

const subjectSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // Mã môn
    name: { type: String, trim: true }, // Tên môn
    convertedCode: { type: String, uppercase: true, trim: true }, // Mã Chuyển đổi
    major: { type: mongoose.Schema.Types.ObjectId, ref: 'Major' },
    block: { type:Number, enum:[1,2,null], default:null },
    totalSessions: { type: Number, enum: [9, 18], default: 18 },
  },
  { timestamps: true },
)

subjectSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Subject', subjectSchema)
