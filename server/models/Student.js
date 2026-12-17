import mongoose from 'mongoose'

export const studentStatuses = Object.freeze({
  HDI:'Học đi', HL:'Học lại', TN:'Tạm ngưng', THO:'Thôi học',
  CTN:'Chờ tốt nghiệp', TNG:'Tốt nghiệp', CHO:'Chờ xếp lớp',
})

// Legacy records may contain fields no longer managed by the application.
export function studentView(student,scope){
  const {_id,code,fullName,major,cohort,studentStatus,updatedAt,createdAt,loginCode,moves}=student
  return {_id,code,fullName,major,cohort,studentStatus,updatedAt,createdAt,...(scope?{}:{loginCode,moves,previousCode:student.previousCode,nextCode:student.nextCode})}
}

const studentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, match: /^[A-Z]{2}\d{5}$/ }, // Mã sinh viên
    fullName: { type: String, required: true, trim: true }, // Họ và Tên
    studentStatus: {type:String, enum:Object.keys(studentStatuses)},
    loginCode: { type: String, lowercase: true, trim: true }, // Mã đăng nhập
    major:{type:mongoose.Schema.Types.ObjectId,ref:'Major'},cohort:{type:String,uppercase:true,trim:true,match:/^K\d{2,4}$/},
    moves:[{kind:String,from:String,to:String,fromMajor:String,toMajor:String,fromGroup:mongoose.Schema.Types.ObjectId,
      toGroup:mongoose.Schema.Types.ObjectId,at:Date,by:String,fullName:String,email:String,reason:String}],
    // References only. Each enrollment stays attached to its original profile.
    previousCode:{type:String,unique:true,sparse:true},
    nextCode:{type:String,unique:true,sparse:true},
    usedCodes:{type:[String],default:undefined},
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentGroup' }, // Lớp sinh viên
  },
  { timestamps: true, toJSON:{transform:(_doc,ret)=>studentView(ret)} },
)

// A current code and every previous code belong to a single student.
studentSchema.index({usedCodes:1},{unique:true,sparse:true})
studentSchema.pre('validate',function(){
  if(this.isNew && this.code)this.usedCodes=[this.code]
})

studentSchema.add({ importMeta: { type: mongoose.Schema.Types.Mixed, select: false } })

export default mongoose.model('Student', studentSchema)
