import {registerCleanup} from '../services/eventCleanup.js'
import {historyActor} from '../services/historyActor.js'
import { eventNotice } from '../services/notices.js'
import { basicName, departmentLabel } from '../services/basicDepartment.js'
import { checkedDate } from '../services/importHistory.js'
import EventPhoto from '../models/EventPhoto.js'
import EventArchive from '../models/EventArchive.js'
import { registerPlans } from './plans.js'
import {requirePeriod} from '../services/periodCatalog.js'
import { Router } from 'express'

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

function eventFilter(req) {
  if (req.user.role === 'lecturer') return { lecturer:req.user._id,assignee:{$in:req.headIds} }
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
  if (req.user.role==='department_head') filter._id = req.query.available==='1'?{$nin:await Department.distinct('lecturers',{head:{$ne:req.user._id}})}:{$in:await Department.distinct('lecturers',{head:req.user._id})}
  res.json(await User.find(filter).select('username fullName email').sort('username').lean())
})
router.get('/department-heads', managers, async (req,res) => {
  res.json(await User.find({ role: 'department_head', isLocked: false }).select('username fullName email').sort('username').lean())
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
  if (!item) throw httpError(404,'Không tìm thấy bộ môn')
  res.json(item)
}
router.post('/departments', managers,saveDepartment)
router.put('/departments/me/lecturers',allowRoles('department_head'),async(req,res)=>{
  const d=await Department.findOne({head:req.user._id}).lean()
  if(!d)throw httpError(404,'Chưa được giao bộ môn')
  const ids=req.body?.lecturers
  if(!Array.isArray(ids)||!ids.every(id=>mongoose.isObjectIdOrHexString(id))||
    await User.countDocuments({_id:{$in:ids},role:'lecturer',isLocked:false})!==ids.length)
    throw httpError(400,'Giảng viên không hợp lệ')
  if(await Department.exists({_id:{$ne:d._id},lecturers:{$in:ids}}))throw httpError(409,'Giảng viên đã thuộc bộ môn khác')
  if(await AcademicEvent.exists({assignee:req.user._id,lecturer:{$in:d.lecturers.filter(id=>!ids.includes(String(id)))},state:{$nin:['completed','cancelled']}}))
    throw httpError(409,'Hãy chuyển sự kiện đang phụ trách trước')
  res.json(await Department.findOneAndUpdate({_id:d._id,head:req.user._id},{$set:{lecturers:ids}},{returnDocument:'after'}))
})
router.put('/departments/:id', managers,saveDepartment)
eventAccess.use('/events',async (req,res,next)=>{
  if(req.user.role==='lecturer'){
    req.headIds=(await Department.distinct('head',{lecturers:req.user._id})).filter(Boolean)
    if(!['GET','HEAD'].includes(req.method) && !/^\/[^/]+\/(archives|plan|bookmark)(\/[^/]+)?$/.test(req.path)){
      return res.status(403).json({error:'Không có quyền quản lý sự kiện'})
    }
  }
  next()
})
registerCleanup(eventAccess,allowRoles('super_admin'))
const deletable={state:{$in:['planned',null]},planState:{$in:['draft',null]},photo:{$exists:false},
  'log.0':{$exists:false},planFile:null,driveUrl:{$in:[null,'']},'cleanedFiles.0':{$exists:false}}
eventAccess.get('/events', async (req,res) => {
  const events = await AcademicEvent.find(eventFilter(req)).sort({createdAt:-1}).lean()
  const allowed=new Set()
  if(events.length&&req.user.role!=='lecturer'){
    const ids=await AcademicEvent.distinct('_id',{_id:{$in:events.map(e=>e._id)},...deletable})
    const filter={event:{$in:ids}}
    const blocked=new Set((await Promise.all([EventArchive.distinct('event',filter),EventPhoto.distinct('event',filter)])).flat().map(String))
    for(const id of ids)if(!blocked.has(String(id)))allowed.add(String(id))
  }
  res.set('Cache-Control','private, no-store').json(events.map(e=>({...e,canDelete:allowed.has(String(e._id)),bookmarked:req.user.bookmarks?.some(id=>String(id)===String(e._id))??false})))
})
eventAccess.put('/events/:id/bookmark',async(req,res)=>{
  if(!await AcademicEvent.exists({_id:req.params.id,...eventFilter(req)}))throw httpError(404,'Không tìm thấy sự kiện')
  const bookmarked=req.body?.bookmarked===true
  await User.updateOne({_id:req.user._id},{[bookmarked?'$addToSet':'$pull']:{bookmarks:req.params.id}})
  res.json({bookmarked})
})
async function assignment(req){
  if(req.body?.assistants?.length)throw httpError(400,'Chỉ chọn một giảng viên phụ trách')
  if(req.user.role!=='department_head') return {assignee:await head(req.body?.assignee)}
  const lecturer=req.body?.lecturer
  if(!mongoose.isObjectIdOrHexString(lecturer) ||
    !await Department.exists({head:req.user._id,lecturers:lecturer}) ||
    !await User.exists({_id:lecturer,role:'lecturer',isLocked:false})){
    throw httpError(400,'Chọn giảng viên thuộc bộ môn phụ trách')
  }
  return {assignee:req.user._id,lecturer}
}
async function details(body,previous={}){
  const fields={}
  if(body.schoolYear||body.term||!previous._id){
    await requirePeriod(body.schoolYear,body.term)
    Object.assign(fields,{schoolYear:body.schoolYear,term:body.term})
  }
  if(body.category)fields.category=title(body.category).slice(0,60)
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
const departmentFor=async head=>(await Department.distinct('_id',{head}))[0]??null
const assigned=e=>[e.assignee,e.lecturer]
router.post('/events', organizers, async (req,res) => {
  const name=title(req.body?.name)
  const fields={createdByRole:req.user.role,name,...await assignment(req),...await details(req.body),
    folders:['Kế hoạch'].map(name=>({name}))}
  fields.department=await departmentFor(fields.assignee)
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
  if(String(previous.assignee)!==String(next.assignee))next.department=await departmentFor(next.assignee)
  const changed=String(previous.assignee)!==String(next.assignee)||
    (next.lecturer && String(previous.lecturer)!==next.lecturer)
  Object.assign(next,await details(req.body,previous.toObject?.()??previous))
  if(changed)Object.assign(next,{planState:'draft',planFile:null,lecturer:next.lecturer||null,driveUrl:null,state:'planned'})
  if(req.body.name!==undefined)next.name=title(req.body.name)
  const update={$set:next}
  if(changed)update.$push={log:{action:'reassign',driveUrl:previous.driveUrl,file:previous.planFile,reason:previous.planState,at:new Date(),...historyActor(req.user)}}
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
    const result=await AcademicEvent.deleteOne({...filter,...deletable},{session})
    if(!result.deletedCount)throw httpError(409,'Chỉ có thể xóa sự kiện chưa gửi và chưa có hồ sơ')
  })
  res.json({deleted:true})
})
registerPlans(eventAccess,eventFilter)
export default router
