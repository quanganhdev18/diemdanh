import {createLecturer,teacherAccess} from '../services/lecturers.js'
import User from '../models/User.js'
import Teacher from '../models/Teacher.js'
import Major from '../models/Major.js'
import {requirePeriod} from '../services/periodCatalog.js'
import CourseClass from '../models/CourseClass.js'
import {checkPolicy,updateSubject} from '../services/subjectPolicy.js'
import {attendancePolicy} from '../rules/status.js'
import {transfer,subjectFields,protectGroup} from '../services/academicChanges.js'
import Subject from '../models/Subject.js'
import {transaction} from '../services/importHistory.js'
import { Router } from 'express'
import { studentHistory,changePreviousCode } from '../services/studentHistory.js'
import Student,{studentView,studentStatuses} from '../models/Student.js'
import { allowRoles } from '../middleware/role.js'
import { getResource, pickFields, removeItem } from '../services/catalog.js'
import { httpError } from '../services/errors.js'

const router = Router()
function catalogInput(model,body){
  const fields=pickFields(model,body)
  if(model===Student && 'studentStatus' in fields &&
    (typeof fields.studentStatus!=='string'||!Object.hasOwn(studentStatuses,fields.studentStatus)))
    throw httpError(400,'Trạng thái sinh viên không hợp lệ')
  return fields
}

async function checkClass(fields){
  const subject=await Subject.findById(fields.subject)
  if(!subject||!String(fields.name).toUpperCase().startsWith(subject.code+'.')||!/^\d{2}$/.test(String(fields.name).slice(subject.code.length+1)))
    throw httpError(400,'Mã lớp phải khớp mã môn, ví dụ COM1031.01')
  if(fields.interCampus&&!String(fields.partnerCampus||'').trim())throw httpError(400,'Nhập cơ sở phối hợp')
}
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GET /api/catalog/classes?q=COM&term=Fall&page=1
router.get('/students/:id/history',allowRoles('lecturer','department_head','super_admin','training'),studentHistory)
router.get('/:resource', async (req, res) => {
  if (req.scope && req.params.resource!=='students') throw httpError(403,'Không đủ quyền')
  const { model, search } = getResource(req.params.resource)
  const { q, page = 1, limit = 20, ...query } = req.query
  const searchFilter = pickFields(model, query)
  if(model===Subject && searchFilter.major){
    searchFilter.$or=[{major:searchFilter.major},{majors:searchFilter.major}]
    delete searchFilter.major
  }
  const filter = req.scope ? { $and: [req.scope[req.params.resource], searchFilter] } : searchFilter
  if(q)(filter.$and??=[]).push({$or:search.map(f=>({[f]:new RegExp(escapeRegex(String(q)),'i')}))})
  const size = Math.min(Math.max(Number(limit) || 20, 1), 200)
  const skip = (Math.max(Number(page) || 1, 1) - 1) * size
  const [items, total] = await Promise.all([
    model.find(filter).sort({ [search[0]]: 1 }).skip(skip).limit(size).lean(),
    model.countDocuments(filter),
  ])
  if(model===Teacher){
    const active=await teacherAccess(items.map(t=>t.user).filter(Boolean))
    const enabled=new Set((await User.distinct('_id',{_id:{$in:items.map(t=>t.user).filter(Boolean)},isLocked:false,role:'lecturer'})).map(String))
    for(const item of items)item.activity=enabled.has(String(item.user))&&active.get(String(item.user))||'inactive'
  }
  res.json({items:model===Student?items.map(s=>studentView(s,req.scope)):model===Subject?items.map(s=>({...s,...attendancePolicy(s)})):items,total})
})

router.get('/students/:id', async (req, res) => {
  const student = await (req.scope ? Student.findOne({ $and:[{_id:req.params.id},req.scope.students] }) : Student.findById(req.params.id)).lean()
  if (!student) throw httpError(404, 'Không tìm thấy sinh viên')
  res.json(studentView(student,req.scope))
})

router.use(allowRoles('super_admin', 'training'))

router.post('/students/:id/transfer',transfer)
router.put('/students/:id/previous-code',changePreviousCode)
router.delete('/students/:id/previous-code',changePreviousCode)

router.post('/:resource', async (req, res) => {
  const { model } = getResource(req.params.resource)
  if(model===Teacher && req.user.role!=='super_admin')throw httpError(403,'Chỉ Đào tạo được tạo tài khoản')
  const fields=catalogInput(model,req.body)
  if(model===Teacher)return res.status(201).set('Cache-Control','no-store').json(await createLecturer(req.body,null,req.app.locals.googleOnly))
  if(model===Student){
    if(!fields.cohort||!fields.major||!await Major.exists({_id:fields.major}))throw httpError(400,'Chọn khóa và chuyên ngành')
    if(await Student.exists({usedCodes:String(fields.code).toUpperCase()}))throw httpError(409,'Mã sinh viên cũ đã được sử dụng')
  }
  if(model===CourseClass){await requirePeriod(fields.schoolYear,fields.term);await checkClass(fields)}
  if(model===Subject){fields.makeupLimit=1;checkPolicy(fields)}
  res.status(201).json(await model.create(model===Subject?await subjectFields(fields):fields))
})

router.patch('/:resource/:id', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const doc = await model.findById(req.params.id)
  if (!doc) throw httpError(404, 'Không tìm thấy')
  if(model===Teacher){
    if(!doc.user && req.user.role!=='super_admin')throw httpError(403,'Chỉ Đào tạo được tạo tài khoản')
    if(!doc.user)return res.set('Cache-Control','no-store').json(await createLecturer(req.body,doc._id,req.app.locals.googleOnly))
    if((req.body.email||'')!==(doc.email||''))throw httpError(409,'Email đăng nhập đã được liên kết')
    const fullName=String(req.body.fullName||'').trim()
    if(!fullName)throw httpError(400,'Nhập họ tên giảng viên')
    return res.json(await transaction(async session=>{
      await User.updateOne({_id:doc.user,role:'lecturer'},{$set:{fullName}},{session})
      doc.fullName=fullName
      return doc.save({session})
    }))
  }
  if(model===Student && req.body.code!==undefined && req.body.code!==doc.code)
    throw httpError(409,'Không thể sửa mã sinh viên')
  const fields=await protectGroup(model,doc,catalogInput(model,req.body))
  if(model===CourseClass){
    await checkClass({...doc.toObject(),...fields})
    const {schoolYear=doc.schoolYear,term=doc.term}=fields
    if(schoolYear!==doc.schoolYear||term!==doc.term)await requirePeriod(schoolYear,term)
  }
  if(model===Subject){fields.makeupLimit=1;return res.json(await updateSubject(doc,fields,req.body.confirmPolicy===true))}
  doc.set(fields)
  res.json(await doc.save())
})

router.delete('/:resource/:id', async (req, res) => {
  await removeItem(req.params.resource, req.params.id)
  res.status(204).end()
})

export default router
