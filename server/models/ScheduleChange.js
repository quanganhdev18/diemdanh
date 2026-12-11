import mongoose from 'mongoose'

const { Schema } = mongoose

// Dùng chung cho Lịch gốc, Lịch đề xuất, Lịch sau khi sửa
const slotSchema = new Schema(
  { date: Date, shift: Number, room: String, teacher: String },
  { _id: false },
)

const scheduleChangeSchema = new Schema(
  {
    externalId: { type: Number, required: true, unique: true }, // ID
    requestedAt: Date,
    requestedBy: String,
    reason: String,
    type: { type: String }, // Hình thức: chuyển lịch, dạy thay
    studentGroup: { type: Schema.Types.ObjectId, ref: 'StudentGroup' },
    groupCode: { type: String, required: true }, // Lớp
    subjectCode: { type: String, required: true },
    sessionNo: Number, // Buổi học thứ
    original: slotSchema,
    proposed: slotSchema,
    final: slotSchema,
    status: String, // Trạng thái đơn
    handledBy: String,
    teacherNote: String,
    hoursPerShift: Number,
    departmentHead: String,
    department: String, // Bộ môn
  },
  { timestamps: true },
)

export default mongoose.model('ScheduleChange', scheduleChangeSchema)
