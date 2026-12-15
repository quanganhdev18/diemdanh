import {checkPolicy,updateSubject} from '../services/subjectPolicy.js'
import {attendancePolicy} from '../rules/status.js'
import {calendar,transfer,subjectFields,protectGroup} from '../services/academicChanges.js'
import Subject from '../models/Subject.js'
import { standingUpdate,withStanding } from '../rules/standing.js'
import { Router } from 'express'
import { studentHistory } from '../services/studentHistory.js'
import Student from '../models/Student.js'
import { allowRoles } from '../middleware/role.js'
import { getResource, pickFields, removeItem } from '../services/catalog.js'
import { httpError } from '../services/errors.js'

const router = Router()
function studentView(student,now,scope){
  const result=withStanding(student,now)
  if(scope){
    delete result.moves
    delete result.statusHistory
    delete result.loginCode
  }
  return result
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
  const now=model===Student?(await calendar()).now:null
  res.json({items:model===Student?items.map(s=>studentView(s,now,req.scope)):model===Subject?items.map(s=>({...s,...attendancePolicy(s)})):items,total})
})

router.get('/students/:id', async (req, res) => {
  const student = await (req.scope ? Student.findOne({ $and:[{_id:req.params.id},req.scope.students] }) : Student.findById(req.params.id)).lean()
  if (!student) throw httpError(404, 'Không tìm thấy sinh viên')
  res.json(studentView(student,(await calendar()).now,req.scope))
})

router.use(allowRoles('super_admin', 'training'))

router.post('/students/:id/transfer',transfer)
router.patch('/students/:id/status',async(req,res)=>{
  const body=req.body??{}
  const student=await Student.findById(req.params.id).lean()
  if(!student) throw httpError(404,'Không tìm thấy sinh viên')
  const {now}=await calendar()
  const update=standingUpdate(student,body,now)
  const audit={by:req.user.username,at:new Date(),from:student.standing||'active',to:update.standing,
    reset:body.confirmReset===true,start:student.leaveStart,period:now}
  const updated=await Student.findOneAndUpdate({_id:student._id,updatedAt:student.updatedAt},
    {$set:update,$push:{statusHistory:audit}},{runValidators:true,returnDocument:'after'}).lean()
  if(!updated) throw httpError(409,'Hồ sơ đã thay đổi. Vui lòng tải lại.')
  res.json(withStanding(updated,now))
})

router.post('/:resource', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const fields=pickFields(model,req.body)
  if(model===Subject)checkPolicy(fields)
  res.status(201).json(await model.create(model===Subject?await subjectFields(fields):fields))
})

router.patch('/:resource/:id', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const doc = await model.findById(req.params.id)
  if (!doc) throw httpError(404, 'Không tìm thấy')
  const fields=await protectGroup(model,doc,pickFields(model,req.body))
  if(model===Subject)return res.json(await updateSubject(doc,fields,req.body.confirmPolicy===true))
  doc.set(fields)
  res.json(await doc.save())
})

router.delete('/:resource/:id', async (req, res) => {
  await removeItem(req.params.resource, req.params.id)
  res.status(204).end()
})

export default router
