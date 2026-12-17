import mongoose from 'mongoose'

const { Schema } = mongoose
const history = new Schema({
  type: { type: String, enum: ['classes','attendance','scores'], required: true },
  schoolYear: String,
  term: String,
  mode: String,
  filename:String,block:Number,subjects:[String],classes:[String],
  dataDate: String,
  uploadedAt: { type: Date, default: Date.now, index: true },
  actor: { type: Schema.Types.ObjectId, ref: 'User' },
  fullName:String,
  email:String,
  username: String,
  summary: Schema.Types.Mixed,
  changedDocuments: Number,
  undoneAt: Date,
  undoneBy: String,
  undoneByFullName: String,
  undoneByEmail: String,
})

// Separate snapshots keep the history list small, even for large workbooks.
const change = new Schema({
  batch: { type: Schema.Types.ObjectId, ref: 'ImportHistory', index: true },
  modelName: String,
  target: Schema.Types.ObjectId,
  before: Schema.Types.Mixed,
  afterHash: String,
}, { minimize: false })

export const ImportChange = mongoose.model('ImportChange', change)
export default mongoose.model('ImportHistory', history)
