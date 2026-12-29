import {startSchedules} from './services/eventSchedule.js'
import AcademicEvent from './models/AcademicEvent.js'
import Department from './models/Department.js'
import {remindCleanup} from './services/eventCleanup.js'
import {backfillStudentMajors} from './services/academicChanges.js'
import {syncClassPeriods} from './services/periodCatalog.js'
import { createApp } from './app.js'
import { connectDb } from './config/db.js'
import { initializeBasicDepartment } from './services/basicDepartment.js'
import { initializeAccounts } from './services/accounts.js'

const app = createApp()
await connectDb()
await initializeAccounts()
await initializeBasicDepartment()
await syncClassPeriods()
await backfillStudentMajors()
for(const d of await Department.find({head:{$ne:null}}).select('head').lean()){
  await AcademicEvent.updateMany({department:{$exists:false},assignee:d.head},{$set:{department:d._id}},{timestamps:false})
}
startSchedules()
const remind=()=>remindCleanup().catch(error=>console.error('Lỗi nhắc dọn ZIP',error.message))
remind()
setInterval(remind,3600000).unref()
const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Server: http://localhost:${port}`))
