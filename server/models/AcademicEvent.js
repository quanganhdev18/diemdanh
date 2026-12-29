import mongoose from 'mongoose'
const { Schema } = mongoose
const image = new Schema({ data: Buffer, type: String }, { _id: false })
const schema = new Schema({
  deletedAt:Date,
  department:{type:Schema.Types.ObjectId,ref:'Department'},
  cleanedFiles:{type:[Schema.Types.ObjectId],default:undefined},
  name: { type: String, trim: true, required: true },
  createdByRole: { type: String, enum: ['training', 'super_admin', 'department_head'], required: true, immutable: true },
  schoolYear:String,term:String,category:String,driveUrl:String,
  location:String,startsAt:String,endsAt:String,eventDate:String,deadline:String,
  state:{type:String,enum:['planned','ongoing','completed','cancelled'],default:'planned'},
  log:[{driveUrl:String,action:String,by:String,fullName:String,email:String,at:Date,file:Schema.Types.ObjectId,reason:String}],
  planState:{type:String,enum:['draft','pending','approved','returned'],default:'draft'},
  planFile:{type:Schema.Types.ObjectId,ref:'EventArchive'},
  lecturer: { type:Schema.Types.ObjectId, ref:'User', default:null },
  assignee: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  photo: { type: image, select: false },
  photoUpdatedAt: Date,
  folders: [{ name: { type: String, required: true, maxlength: 120 } }],
  galleryRevision: { type: Number, select: false },
}, { timestamps: true })
schema.index({deletedAt:1,state:1,startsAt:1,endsAt:1})
export default mongoose.model('AcademicEvent', schema)
