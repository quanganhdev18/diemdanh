import mongoose from 'mongoose'

const teacherSchema = new mongoose.Schema({
  email:{type:String,lowercase:true,trim:true,unique:true,sparse:true},
  user:{type:mongoose.Schema.Types.ObjectId,ref:'User',unique:true,sparse:true},
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  fullName: { type: String, trim: true },
})

export default mongoose.model('Teacher', teacherSchema)
