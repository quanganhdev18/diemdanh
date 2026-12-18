import mongoose from 'mongoose'

export const ROLES = ['super_admin', 'training', 'department_head', 'lecturer']

const userSchema = new mongoose.Schema(
  {
    googleEnabled: { type: Boolean, default: false },
    email:{type:String,trim:true,lowercase:true,unique:true,sparse:true},
    bookmarks:[{type:mongoose.Schema.Types.ObjectId,ref:'AcademicEvent'}],
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, trim: true },
    role: { type: String, enum: ROLES, required: true },
    mustChangePassword: { type: Boolean, default: true },
    isLocked: { type: Boolean, default: false },
    sessionVersion: { type: Number, default: 0 },
    lastLoginAt: Date,
  },
  { timestamps: true },
)

export default mongoose.model('User', userSchema)
