import mongoose from 'mongoose'
import {previewFresh,seedFresh} from '../services/freshSeed.js'
import {connectForSeed,connectionHint} from '../services/seedConnection.js'

let connecting=false
try {
  const mode=process.argv.length===3 && process.argv[2]
  if(mode==='--check' || mode==='--reset-data'){
    connecting=true
    await connectForSeed(mode==='--check')
    connecting=false
  }
  if(mode==='--check'){
    console.log('Kết nối MongoDB thành công. Chưa ghi dữ liệu.')
  }else if(mode==='--reset-data'){
    console.log('Làm mới dữ liệu học vụ, bộ môn, sự kiện, thông báo và lịch sử nhập. Giữ tài khoản và cài đặt.')
    const {created,report}=await seedFresh()
    console.log('Đã hoàn tất giao dịch.',report)
    for(const {username,password} of created) console.log('Tài khoản mới',username,process.env.DEMO_PASSWORD?'· dùng mật khẩu demo':'· mật khẩu tạm '+password)
    if(!created.length)console.log('Giữ nguyên tất cả mật khẩu hiện có.')
  }else{
    console.log('Xem trước, chưa ghi database.',await previewFresh())
    console.log('Dùng --reset-data để thay toàn bộ dữ liệu nghiệp vụ bằng dữ liệu mẫu. Giữ tài khoản và cài đặt.')
  }
}catch(error){
  const known=['MISSING_URI','ACCOUNT_UNAVAILABLE','IMPORT_FAILED','VERIFY_FAILED']
  if(connecting)console.error('Không kết nối được MongoDB.',connectionHint(error))
  else console.error('Seed chưa hoàn tất.',known.includes(error.message)?error.message:error.code||error.cause?.code||error.name)
  process.exitCode=1
}finally{await mongoose.disconnect()}
