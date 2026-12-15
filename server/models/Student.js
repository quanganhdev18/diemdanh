import { standings } from '../rules/standing.js'
import mongoose from 'mongoose'

const studentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, match: /^PA\d{5}$/ }, // Mã sinh viên
    fullName: { type: String, required: true, trim: true }, // Họ và Tên
    loginCode: { type: String, lowercase: true, trim: true }, // Mã đăng nhập
    moves:[{from:String,to:String,fromMajor:String,toMajor:String,fromGroup:mongoose.Schema.Types.ObjectId,
      toGroup:mongoose.Schema.Types.ObjectId,at:Date,by:String,reason:String}],
    statusHistory:[{at:Date,by:String,from:String,to:String,reset:Boolean,start:Number,period:Number}],
    standing: {type:String,enum:standings},
    admission: Number,
    codeHistory:[{from:String,to:String,action:{type:String,enum:['continue','reset']},period:Number,by:String,at:Date}],
    usedCodes:{type:[String],default:undefined},
    leaveStart: Number,
    resetBefore: Number,
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentGroup' }, // Lớp sinh viên
  },
  { timestamps: true },
)

// A current code and every previous code belong to a single student.
studentSchema.index({usedCodes:1},{unique:true,sparse:true})
studentSchema.pre('validate',function(){
  if(this.isNew && this.code)this.usedCodes=[this.code]
})

studentSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Student', studentSchema)
