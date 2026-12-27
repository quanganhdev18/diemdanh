import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['import_result', 'fail_risk', 'dropout_risk','event','cleanup'], required: true },
    message: { type: String, required: true },
    event:{type:mongoose.Schema.Types.ObjectId,ref:'AcademicEvent'},
    batch:mongoose.Schema.Types.ObjectId,
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'CourseClass' },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
)

notificationSchema.index({recipient:1,event:1},{unique:true,partialFilterExpression:{type:'cleanup'}})
export default mongoose.model('Notification', notificationSchema)
