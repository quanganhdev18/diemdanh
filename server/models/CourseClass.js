import mongoose from 'mongoose'

const { Schema } = mongoose
export const TERMS = ['Spring', 'Summer', 'Fall']

// Lớp môn học, ví dụ COM109.01: một môn trong một học kỳ, một block
// 'COM109.1' và 'COM109.01' được coi là một
const normalizeName = (v) => v?.trim().toUpperCase().replace(/\.(\d)$/, '.0$1')

const courseClassSchema = new Schema(
  {
    attendancePolicy: {type:new Schema({totalSessions:Number,maxAbsences:Number,makeupLimit:Number},{_id:false})},
    interCampus:Boolean,partnerCampus:{type:String,trim:true},
    externalId: Number, // id lớp
    name: { type: String, required: true, set: normalizeName }, // Tên lớp môn
    subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    schoolYear: { type: String, required: true, match: /^\d{4}-\d{4}$/ },
    term: { type: String, enum: TERMS, required: true },
    block: { type: Number, enum: [1, 2, null], default: null },
    shift: Number, // Ca học
    startDate: Date,
    endDate: Date,
    teacher: { type: Schema.Types.ObjectId, ref: 'Teacher' },
    room: { type: Schema.Types.ObjectId, ref: 'Room' },
    declaredSize: Number, // số lượng sinh viên ghi trong file
  },
  { timestamps: true },
)

courseClassSchema.index({ name: 1, subject: 1, schoolYear: 1, term: 1, block: 1 }, { unique: true })

courseClassSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('CourseClass', courseClassSchema)
