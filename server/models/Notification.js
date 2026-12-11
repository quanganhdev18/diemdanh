import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['import_result', 'fail_risk', 'dropout_risk'], required: true },
    message: { type: String, required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseClass' },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
)

export default mongoose.model('Notification', notificationSchema)
