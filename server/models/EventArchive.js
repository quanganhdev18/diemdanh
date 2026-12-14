import mongoose from 'mongoose'
const { Schema } = mongoose
export default mongoose.model('EventArchive',new Schema({
  event:{type:Schema.Types.ObjectId,ref:'AcademicEvent',required:true,index:true},
  folder:{type:Schema.Types.ObjectId,required:true},
  author:{type:Schema.Types.ObjectId,ref:'User',required:true},
  name:{type:String,required:true,maxlength:180},
  data:{type:Buffer,required:true,select:false}
},{timestamps:true}))
