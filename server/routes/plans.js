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
  router.post(root+'/plan',async(req,res)=>{
    const {action,fileId}=req.body??{}
    if(!mongoose.isObjectIdOrHexString(fileId)) throw httpError(400,'Chọn tệp kế hoạch')
    const filter=scope(req)
    let state
    if(action==='submit' && req.user.role==='lecturer'){
      if(!await EventArchive.exists({_id:fileId,event:req.params.id,author:req.user._id})) throw missing()
      filter.planState={$in:['draft','returned',null]}
      state='pending'
    } else if(['approve','return'].includes(action) && req.user.role==='department_head'){
      filter.planState='pending'
      filter.planFile=fileId
      state=action==='approve'?'approved':'returned'
    } else throw httpError(403,'Không đủ quyền thực hiện thao tác này')
    const updated=await AcademicEvent.findOneAndUpdate(filter,{$set:{planState:state,planFile:fileId}},{returnDocument:'after'})
    if(!updated) throw httpError(409,'Kế hoạch đã thay đổi hoặc không thuộc phạm vi của bạn')
    res.json(updated)
  })
}
