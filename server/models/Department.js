import mongoose from 'mongoose'
const { Schema } = mongoose
const schema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  code: {type:String,unique:true,sparse:true},
  head: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  lecturers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  majors: [{ type: Schema.Types.ObjectId, ref: 'Major' }],
})
schema.index({ majors: 1 }, { unique: true, partialFilterExpression: { 'majors.0': { $exists: true } } })
schema.index({head:1},{name:'one_head',unique:true,partialFilterExpression:{head:{$type:'objectId'}}})
schema.index({lecturers:1},{unique:true,partialFilterExpression:{'lecturers.0':{$exists:true}}})
export default mongoose.model('Department', schema)
