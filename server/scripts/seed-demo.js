import {seedPeriods} from '../services/periodCatalog.js'
import mongoose from 'mongoose'
import Major from '../models/Major.js'
import Department from '../models/Department.js'
import StudentGroup from '../models/StudentGroup.js'
import Student from '../models/Student.js'
import Subject from '../models/Subject.js'
import CourseClass from '../models/CourseClass.js'
import Enrollment from '../models/Enrollment.js'
import { demoData } from '../templates/demo.js'
import { buildRows, summarize } from '../rules/report.js'

const models = { departments:Department, majors:Major, groups:StudentGroup, subjects:Subject, classes:CourseClass, students:Student, enrollments:Enrollment }
const data = demoData()
try {
  for (const [key, Model] of Object.entries(models)) {
    for (const item of data[key]) await new Model(item).validate()
  }
  if (process.argv.includes('--preview')) {
    console.log(JSON.stringify(summarize(buildRows(data)),null,2))
  } else {
    if (!process.env.MONGODB_URI) throw new Error('MISSING_URI')
    await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000})
    await Promise.all(Object.values(models).map(Model=>Model.init()))
    const added = await mongoose.connection.transaction(async session=>{
      await seedPeriods(data.classes,session)
      let count = 0
      for (const [key,Model] of Object.entries(models)) {
        for (const item of data[key]) {
          const filter=Model===Department && item.code==='CB'?{code:'CB'}:{_id:item._id}
          const result = await Model.updateOne(filter,{$setOnInsert:item},{upsert:true,session,timestamps:false})
          count += result.upsertedCount
        }
      }
      return count
    })
    const stored = {}
    for (const [key,Model] of Object.entries(models)) {
      stored[key] = await Model.find({_id:{$in:data[key].map(doc=>doc._id)}}).lean()
    }
    console.log('Đã thêm '+added+' bản ghi mẫu. Fall · 2026-2027')
    console.log(JSON.stringify(summarize(buildRows(stored)),null,2))
  }
} catch(error) {
  console.error(error.code===11000 ? 'Trùng mã với dữ liệu hiện có. Đã hủy giao dịch.' :
    'Seed chưa hoàn tất: '+error.name+' ('+(error.code || error.cause?.code || 'kiểm tra cấu hình MongoDB')+')')
  process.exitCode=1
} finally { await mongoose.disconnect() }
