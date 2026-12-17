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
const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Server: http://localhost:${port}`))
