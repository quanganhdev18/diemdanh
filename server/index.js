import { createApp } from './app.js'
import { connectDb } from './config/db.js'
import { initializeAccounts } from './services/accounts.js'

const app = createApp()
await connectDb()
await initializeAccounts()
const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Server: http://localhost:${port}`))
