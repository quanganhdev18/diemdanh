import {historyActor} from '../services/historyActor.js'
import {eventNotice} from '../services/notices.js'
import multer from 'multer'
import mongoose from 'mongoose'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import { httpError } from '../services/errors.js'

const upload = multer({storage:multer.memoryStorage(),defParamCharset:'utf8',limits:{fileSize:10*1024*1024,files:1}})
const missing = () => httpError(404,'Không tìm thấy sự kiện hoặc tệp')
export function validZip(bytes) {
  if (!bytes || bytes.length<22 || bytes.readUInt32LE(0)!==0x04034b50) return false
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
    if(bytes.readUInt32LE(i)!==0x06054b50 || i+22+bytes.readUInt16LE(i+20)!==bytes.length) continue
    const offset=bytes.readUInt32LE(i+16)
    return bytes.readUInt16LE(i+10)>0 && offset+46<=i && offset+bytes.readUInt32LE(i+12)===i &&
      bytes.readUInt32LE(offset)===0x02014b50
  }
  return false
}
export function registerPlans(router,eventFilter) {
  const root='/events/:id'
  const scope=req=>({_id:req.params.id,...eventFilter(req)})
  router.post(root+'/archives',upload.single('archive'),async(req,res)=>{
    if(req.user.role!=='lecturer')throw httpError(403,'Chỉ giảng viên phụ trách được nộp')
    const name=req.file?.originalname?.split(/[\\/]/).pop()
    if (!name || name.length>180 || !/\.zip$/i.test(name) || !validZip(req.file.buffer)) {
      throw httpError(400,'Cần tệp ZIP có nội dung, tối đa 10 MB')
    }
    const result=await mongoose.connection.transaction(async session=>{
      const event=await AcademicEvent.findOneAndUpdate(scope(req),{$inc:{galleryRevision:1}},{session})
      if(!event || !event.folders.id(req.body.folder)) throw missing()
      const [file]=await EventArchive.create([{event:event._id,folder:req.body.folder,name,
        author:req.user._id,data:req.file.buffer}],{session})
      return {_id:file._id,name}
    })
    res.json(result)
  })
  router.get(root+'/archives/:fileId',async(req,res)=>{
    if(!await AcademicEvent.exists(scope(req))) throw missing()
    const file=await EventArchive.findOne({_id:req.params.fileId,event:req.params.id}).select('+data')
    if(!file) throw missing()
    res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).attachment(file.name).type('application/zip').send(file.data)
  })
  router.delete(root+'/archives/:fileId',async(req,res)=>{
    await mongoose.connection.transaction(async session=>{
      const event=await AcademicEvent.findOneAndUpdate(scope(req),{$inc:{galleryRevision:1}},{session})
      if(!event)throw missing()
      if(String(event.planFile)===req.params.fileId||event.log.some(l=>String(l.file)===req.params.fileId))
        throw httpError(409,'Tệp thuộc lịch sử kế hoạch')
      const filter={event:event._id,_id:req.params.fileId}
      if(req.user.role==='lecturer')filter.author=req.user._id
      if(!(await EventArchive.deleteOne(filter,{session})).deletedCount)throw missing()
    })
    res.json({deleted:true})
  })
  router.post(root+'/plan',async(req,res)=>{
    const {action,fileId=null}=req.body??{}
    const driveUrl=String(req.body?.driveUrl??'').trim()||null
    if(Boolean(fileId)===Boolean(driveUrl) || (fileId&&!mongoose.isObjectIdOrHexString(fileId)) ||
      (driveUrl&&(!/^https:\/\/drive\.google\.com\/[^\s]+$/i.test(driveUrl)||driveUrl.length>2048)))
      throw httpError(400,'Chọn một tệp ZIP hoặc một liên kết Google Drive hợp lệ')
    const filter=scope(req)
    let state
    const reason=String(req.body.reason??'').trim()
    if(action==='return'&&!reason)throw httpError(400,'Nhập lý do trả lại')
    filter.state={$nin:['completed','cancelled']}
    if(['submit','revise'].includes(action) && req.user.role==='lecturer'){
      filter.lecturer=req.user._id
      filter.planState=action==='revise'?'approved':{$in:['draft','returned',null]}
      if(action==='revise'&&fileId)filter.planFile={$ne:fileId}
      state='pending'
    } else if(['approve','return'].includes(action) && req.user.role==='department_head'){
      filter.planState='pending'
      filter.planFile=fileId
      filter.driveUrl=driveUrl
      state=action==='approve'?'approved':'returned'
    } else throw httpError(403,'Không đủ quyền thực hiện thao tác này')
    const updated=await mongoose.connection.transaction(async session=>{
      if(state==='pending' && fileId && !await EventArchive.exists({_id:fileId,event:req.params.id,author:req.user._id}).session(session))throw missing()
      const log={driveUrl,action,...historyActor(req.user),at:new Date(),reason,file:fileId}
      const item=await AcademicEvent.findOneAndUpdate(filter,{$set:{driveUrl,planState:state,planFile:fileId,...(state==='pending'?{state:'planned'}:{})},$push:{log}},{session,returnDocument:'after'})
      if(!item)throw httpError(409,'Kế hoạch đã thay đổi hoặc không thuộc phạm vi của bạn')
      await eventNotice(item,state==='pending'?[item.assignee]:[item.lecturer],
        state==='pending'?'Kế hoạch chờ duyệt':state==='approved'?'Đã duyệt kế hoạch':'Trả lại kế hoạch · '+reason,session)
      return item
    })
    res.json(updated)
  })
}
