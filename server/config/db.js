import mongoose from 'mongoose'

export async function connectDb(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('Thiếu MONGODB_URI')
  await mongoose.connect(uri)
}
