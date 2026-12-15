import { eventNotice } from '../services/notices.js'
import { basicName, departmentLabel } from '../services/basicDepartment.js'
import { checkedDate } from '../services/importHistory.js'
import EventPhoto from '../models/EventPhoto.js'
import EventArchive from '../models/EventArchive.js'
import { registerPlans } from './plans.js'
import { registerGallery } from './gallery.js'
import { Router } from 'express'
import multer from 'multer'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Major from '../models/Major.js'
import Department from '../models/Department.js'
import AcademicEvent from '../models/AcademicEvent.js'
import { allowRoles } from '../middleware/role.js'
import { httpError } from '../services/errors.js'

const router = Router()
export const eventAccess = Router()
const organizers=allowRoles('super_admin','training','department_head')
const managers = allowRoles('super_admin', 'training')
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } })
function eventFilter(req) {
  if (req.user.role === 'lecturer') return { $or:[{lecturer:req.user._id},{assistants:req.user._id}],assignee:{$in:req.headIds} }
  return req.user.role === 'department_head' ? { assignee: req.user._id } : {}
}
function title(value) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, 'Thiếu tên')
  return value.trim()
}
async function head(id) {
  if (!mongoose.isObjectIdOrHexString(id) || !await User.exists({ _id: id, role: 'department_head', isLocked: false })) {
    throw httpError(400, 'Người phụ trách không hợp lệ')
  }
  return id
}
router.get('/lecturers',allowRoles('department_head','super_admin','training'),async (req,res)=>{
  const filter = {role:'lecturer',isLocked:false}
  if (req.user.role==='department_head') filter._id = {$in:await Department.distinct('lecturers',{head:req.user._id})}
  res.json(await User.find(filter).select('username fullName').sort('username').lean())
})
router.get('/department-heads', managers, async (req,res) => {
  res.json(await User.find({ role: 'department_head', isLocked: false }).select('username fullName').sort('username').lean())
})
router.get('/departments', managers, async (req,res) => {
  const items=await Department.find().sort('name').lean()
  res.json(items.map(d=>({...d,name:departmentLabel(d)})))
})
async function saveDepartment(req,res) {
  const { name, majors, lecturers, head: assignee } = req.body ?? {}
  if (!Array.isArray(majors) || !majors.every(id => mongoose.isObjectIdOrHexString(id)) ||
      await Major.countDocuments({ _id: { $in: majors } }) !== majors.length) throw httpError(400, 'Chuyên ngành không hợp lệ')
  const fields = { name: title(name), majors, head: assignee ? await head(assignee) : null }
  if(req.body.basic!==undefined)throw httpError(400,'Bộ môn Cơ bản là một đơn vị riêng. Hãy tải lại trang.')
  if(basicName.test(fields.name) && (!req.params.id || !await Department.exists({_id:req.params.id,code:'CB'})))
    throw httpError(409,'Bộ môn Cơ bản đã có trong danh sách')
  if (lecturers!==undefined) {
    if (!Array.isArray(lecturers) || !lecturers.every(id=>mongoose.isObjectIdOrHexString(id)) ||
      await User.countDocuments({_id:{$in:lecturers},role:'lecturer',isLocked:false})!==lecturers.length) {
      throw httpError(400,'Giảng viên không hợp lệ')
    }
    fields.lecturers=lecturers
  }
  const conflicts=[]
  if(fields.head)conflicts.push({head:fields.head})
  if(fields.lecturers?.length)conflicts.push({lecturers:{$in:fields.lecturers}})
  if(conflicts.length && await Department.exists({$or:conflicts,...(req.params.id?{_id:{$ne:req.params.id}}:{})}))
    throw httpError(409,'Trưởng bộ môn hoặc giảng viên đã được phân công')
  if (!req.params.id) return res.status(201).json(await Department.create(fields))
  const item = await Department.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: 'after', runValidators: true })
  if (!item) throw httpError(404,'Không tìm thấy ngành')
  res.json(item)
}
router.post('/departments', managers,saveDepartment)
router.put('/departments/:id', managers,saveDepartment)
eventAccess.use('/events',async (req,res,next)=>{
  if(req.user.role==='lecturer'){
    req.headIds=(await Department.distinct('head',{lecturers:req.user._id})).filter(Boolean)
    if(!['GET','HEAD'].includes(req.method) && !/^\/[^/]+\/(archives|plan|photos|photo|folders)(\/[^/]+)?$/.test(req.path)){
      return res.status(403).json({error:'Không có quyền quản lý sự kiện'})
    }
  }
  next()
})
eventAccess.get('/events', async (req,res) => {
  const events = await AcademicEvent.find(eventFilter(req)).sort({createdAt:-1}).lean()
  res.set('Cache-Control','private, no-store').json(events)
})
async function assignment(req){
  if(req.user.role!=='department_head') return {assignee:await head(req.body?.assignee)}
  const lecturer=req.body?.lecturer
  if(!mongoose.isObjectIdOrHexString(lecturer) ||
    !await Department.exists({head:req.user._id,lecturers:lecturer}) ||
    !await User.exists({_id:lecturer,role:'lecturer',isLocked:false})){
    throw httpError(400,'Chọn giảng viên thuộc ngành phụ trách')
  }
  const assistants=req.body.assistants??[]
  if(!Array.isArray(assistants)||assistants.includes(lecturer)||new Set(assistants).size!==assistants.length)
    throw httpError(400,'Không chọn trùng giảng viên')
  for(const id of assistants){
    if(!mongoose.isObjectIdOrHexString(id)||!await Department.exists({head:req.user._id,lecturers:id})||
      !await User.exists({_id:id,role:'lecturer',isLocked:false}))throw httpError(400,'Giảng viên phối hợp không thuộc ngành')
  }
  return {assignee:req.user._id,lecturer,assistants}
}
function details(body,previous={}){
  const fields={}
  for(const key of ['deadline','eventDate'])if(key in body)fields[key]=body[key]?checkedDate(body[key]):''
  if('location' in body)fields.location=String(body.location).trim()
  if('state' in body){
    if(!['planned','ongoing','completed','cancelled'].includes(body.state))throw httpError(400,'Trạng thái không hợp lệ')
    if(['ongoing','completed'].includes(body.state)&&previous.planState!=='approved')throw httpError(409,'Kế hoạch chưa được duyệt')
    fields.state=body.state
  }
  const {deadline,eventDate}={...previous,...fields}
  if(deadline&&eventDate&&deadline>eventDate)throw httpError(400,'Hạn nộp sau ngày tổ chức')
  return fields
}
const assigned=e=>[e.assignee,e.lecturer,...(e.assistants??[])]
router.post('/events', organizers, async (req,res) => {
  const name=title(req.body?.name)
  const fields={createdByRole:req.user.role,name,...await assignment(req),...details(req.body),
    folders:['Kế hoạch','Ảnh','Minh chứng'].map(name=>({name}))}
  const event=await mongoose.connection.transaction(async session=>{
    const [item]=await AcademicEvent.create([fields],{session})
    await eventNotice(item,assigned(item),'Phân công mới',session)
    return item
  })
  res.status(201).json(event)
})
router.patch('/events/:id', organizers, async (req,res) => {
  const next=await assignment(req)
  const filter={_id:req.params.id,...eventFilter(req)}
  const previous=await AcademicEvent.findOne(filter)
  if(!previous)throw httpError(404,'Không tìm thấy sự kiện')
  const changed=String(previous.assignee)!==String(next.assignee)||
    (next.lecturer && String(previous.lecturer)!==next.lecturer)
  Object.assign(next,details(req.body,previous.toObject?.()??previous))
  if(changed)Object.assign(next,{planState:'draft',planFile:null,lecturer:next.lecturer||null,assistants:next.assistants||[],state:'planned'})
  if(req.body.name!==undefined)next.name=title(req.body.name)
  const update={$set:next}
  if(changed)update.$push={log:{action:'reassign',file:previous.planFile,reason:previous.planState,at:new Date(),by:req.user.username}}
  const item=await mongoose.connection.transaction(async session=>{
    const result=await AcademicEvent.findOneAndUpdate({...filter,assignee:previous.assignee,updatedAt:previous.updatedAt},update,{returnDocument:'after',session})
    if(!result)throw httpError(409,'Sự kiện đã thay đổi')
    await eventNotice(result,assigned(result),'Cập nhật phân công hoặc lịch sự kiện',session)
    return result
  })
  res.json(item)
})
router.delete('/events/:id',organizers,async(req,res)=>{
  const filter={_id:req.params.id,...eventFilter(req)}
  await mongoose.connection.transaction(async session=>{
    if(!await AcademicEvent.exists(filter).session(session))throw httpError(404,'Không tìm thấy sự kiện')
    if(await EventPhoto.exists({event:req.params.id}).session(session)||await EventArchive.exists({event:req.params.id}).session(session))
      throw httpError(409,'Còn hồ sơ. Hãy hủy sự kiện để giữ lịch sử.')
    const result=await AcademicEvent.deleteOne({...filter,photo:{$exists:false},'log.0':{$exists:false},planFile:null},{session})
    if(!result.deletedCount)throw httpError(409,'Sự kiện còn ảnh hoặc lịch sử phê duyệt')
  })
  res.json({deleted:true})
})
eventAccess.get('/events/:id/photo', async (req,res) => {
  const event = await AcademicEvent.findOne({ _id:req.params.id,...eventFilter(req) }).select('+photo')
  if (!event?.photo) throw httpError(404,'Không tìm thấy ảnh')
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}).type(event.photo.type).send(event.photo.data)
})
eventAccess.put('/events/:id/photo',upload.single('photo'), async (req,res) => {
  const bytes = req.file?.buffer
  const png = bytes?.subarray(0,8).toString('hex') === '89504e470d0a1a0a'
  if (!png && bytes?.subarray(0,3).toString('hex') !== 'ffd8ff') throw httpError(400,'Chọn ảnh PNG hoặc JPEG')
  const result = await AcademicEvent.updateOne({ _id:req.params.id,...eventFilter(req) },
    { $set: { photo: { data:bytes,type:png?'image/png':'image/jpeg' }, photoUpdatedAt:new Date() } })
  if (!result.matchedCount) throw httpError(404,'Không tìm thấy sự kiện')
  res.status(204).end()
})
registerGallery(eventAccess, eventFilter)
registerPlans(eventAccess,eventFilter)
export default router
