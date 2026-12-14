import mongoose from 'mongoose'
const { Schema } = mongoose
const schema = new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  head: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  lecturers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  majors: [{ type: Schema.Types.ObjectId, ref: 'Major' }],
})
schema.index({ majors: 1 }, { unique: true, partialFilterExpression: { 'majors.0': { $exists: true } } })
export default mongoose.model('Department', schema)
