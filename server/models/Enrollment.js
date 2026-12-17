import mongoose from 'mongoose'

const { Schema } = mongoose

const attendanceSchema = new Schema(
  {
    date: { type: Date, required: true }, // Ngày học
    shift: { type: Number, required: true }, // Ca học
    absenceReason:String,adjusted:Boolean,
    status: { type: String, enum: ['present', 'absent', 'makeup'], required: true },
    teacher: { type: Schema.Types.ObjectId, ref: 'Teacher' },
    room: { type: Schema.Types.ObjectId, ref: 'Room' },
    note: String, // ghi chú
    lessonNote: String, // ghi chú buổi học
  },
  { _id: false },
)

const score = { type: Number, min: 0, max: 10, default: null }

const enrollmentSchema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    class: { type: Schema.Types.ObjectId, ref: 'CourseClass', required: true },
    attendance: [attendanceSchema],
    corrections:[{date:Date,shift:Number,action:String,from:String,to:String,reason:String,by:String,fullName:String,email:String,at:Date}],
    componentScore: score,
    examScore: score,
  },
  { timestamps: true },
)

enrollmentSchema.index({ student: 1, class: 1 }, { unique: true })

enrollmentSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Enrollment', enrollmentSchema)
