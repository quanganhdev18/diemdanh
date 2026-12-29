import {syncEvent,notifyTransition} from '../services/eventSchedule.js'
import {vietnamMinute} from '../rules/eventSchedule.js'
import {tmpdir} from 'node:os'
import {unlink} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
export {validZip} from '../services/eventZip.js'
import {maxZip,validZipFile,storeZip,removeBlobs,bucket} from '../services/eventZip.js'
import {historyActor} from '../services/historyActor.js'
import {eventNotice} from '../services/notices.js'
import multer from 'multer'
import mongoose from 'mongoose'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import { httpError } from '../services/errors.js'

const upload = multer({dest:tmpdir(),defParamCharset:'utf8',limits:{fileSize:maxZip+1,files:1}})
const missing = () => httpError(404,'Không tìm thấy sự kiện hoặc tệp')
export function registerPlans(router,eventFilter) {
  const root='/events/:id'
  const scope=req=>({_id:req.params.id,...eventFilter(req)})
  const active=req=>({...scope(req),state:{$nin:['completed','cancelled']}})
  router.post(root+'/archives',async(req,res,next)=>{
    if(req.user.role!=='lecturer')throw httpError(403,'Chỉ giảng viên phụ trách được nộp')
    if(!await AcademicEvent.exists(active(req)))throw missing()
    upload.single('archive')(req,res,error=>next(error?.code==='LIMIT_FILE_SIZE'?httpError(413,'ZIP vượt quá 100 MB'):error))
  },async(req,res)=>{
    try{
      if(req.file?.size>maxZip)throw httpError(413,'ZIP vượt quá 100 MB')
      const name=req.file?.originalname
      if(!name||name.length>180||!/\.zip$/i.test(name)||!await validZipFile(req.file))
        throw httpError(400,'Cần tệp ZIP có nội dung, tối đa 100 MB')
      const result=await storeZip(req.file,name,storage=>mongoose.connection.transaction(async session=>{
        const event=await AcademicEvent.findOneAndUpdate(active(req),{$inc:{galleryRevision:1}},{session})
        if(!event||!event.folders.id(req.body.folder))throw missing()
        const [file]=await EventArchive.create([{event:event._id,folder:req.body.folder,name,
          author:req.user._id,...storage}],{session})
        return {_id:file._id,name}
      }))
      res.json(result)
    }finally{if(req.file)await unlink(req.file.path)}
  })
  router.get(root+'/archives/:fileId',async(req,res)=>{
    if(!await AcademicEvent.exists(scope(req))) throw missing()
    const file=await EventArchive.findOne({_id:req.params.fileId,event:req.params.id}).select('+data')
    if(!file) throw missing()
    res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).attachment(file.name).type('application/zip')
    if(file.gridId)return pipeline(bucket().openDownloadStream(file.gridId),res)
    res.send(file.data)
  })
  router.delete(root+'/archives/:fileId',async(req,res)=>{
    await mongoose.connection.transaction(async session=>{
      const event=await AcademicEvent.findOneAndUpdate(active(req),{$inc:{galleryRevision:1}},{session})
      if(!event)throw missing()
      if(String(event.planFile)===req.params.fileId||event.log.some(l=>String(l.file)===req.params.fileId))
        throw httpError(409,'Tệp thuộc lịch sử kế hoạch')
      const filter={event:event._id,_id:req.params.fileId}
      if(req.user.role==='lecturer')filter.author=req.user._id
      const removed=await EventArchive.findOneAndDelete(filter,{session})
      if(!removed)throw missing()
      if(removed.gridId)await removeBlobs([removed.gridId],session)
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
      if(action==='revise')filter.$nor=[{endsAt:{$lte:vietnamMinute()}}]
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
      const before=action==='revise'?await AcademicEvent.findOne(filter).select('state').session(session):null
      const log={driveUrl,action,...historyActor(req.user),at:new Date(),reason,file:fileId}
      const item=await AcademicEvent.findOneAndUpdate(filter,{$set:{driveUrl,planState:state,planFile:fileId,...(state==='pending'?{state:'planned'}:{})},$push:{log}},{session,returnDocument:'after'})
      if(!item)throw httpError(409,'Kế hoạch đã thay đổi hoặc không thuộc phạm vi của bạn')
      await eventNotice(item,state==='pending'?[item.assignee]:[item.lecturer],
        state==='pending'?'Kế hoạch chờ duyệt':state==='approved'?'Đã duyệt kế hoạch':'Trả lại kế hoạch · '+reason,session)
      if(before?.state==='ongoing')await notifyTransition(item,before.state,session)
      return state==='approved'?syncEvent(item,session):item
    })
    res.json(updated)
  })
}
