import mongoose from 'mongoose'
const { Schema } = mongoose
export default mongoose.model('EventArchive',new Schema({
  event:{type:Schema.Types.ObjectId,ref:'AcademicEvent',required:true,index:true},
  folder:{type:Schema.Types.ObjectId,required:true},
  author:{type:Schema.Types.ObjectId,ref:'User',required:true},
  name:{type:String,required:true,maxlength:180},
  gridId:Schema.Types.ObjectId,sizeBytes:Number,
  data:{type:Buffer,required(){return !this.gridId},select:false}
},{timestamps:true}))
