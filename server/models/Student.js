import { standings } from '../rules/standing.js'
import mongoose from 'mongoose'

const studentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, match: /^PA\d{5}$/ }, // Mã sinh viên
    fullName: { type: String, required: true, trim: true }, // Họ và Tên
    loginCode: { type: String, lowercase: true, trim: true }, // Mã đăng nhập
    standing: {type:String,enum:standings},
    leaveStart: Number,
    resetBefore: Number,
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentGroup' }, // Lớp sinh viên
  },
  { timestamps: true },
)

studentSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Student', studentSchema)
