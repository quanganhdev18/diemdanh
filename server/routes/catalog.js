import {requirePeriod} from '../services/periodCatalog.js'
import CourseClass from '../models/CourseClass.js'
import {checkPolicy,updateSubject} from '../services/subjectPolicy.js'
import {attendancePolicy} from '../rules/status.js'
import {calendar,transfer,subjectFields,protectGroup} from '../services/academicChanges.js'
import Subject from '../models/Subject.js'
import {studyProgress} from '../services/studyProgress.js'
import {transaction} from '../services/importHistory.js'
import { standingUpdate,withStanding,inputPeriod } from '../rules/standing.js'
import { Router } from 'express'
import { studentHistory } from '../services/studentHistory.js'
import Student from '../models/Student.js'
import { allowRoles } from '../middleware/role.js'
import { getResource, pickFields, removeItem } from '../services/catalog.js'
import { httpError } from '../services/errors.js'

const router = Router()
function studentView(student,now,scope,progress){
  const result=withStanding(student,now,progress.get(String(student._id)))
  delete result.usedCodes
  if(scope){
    delete result.codeHistory
    delete result.debts
    delete result.moves
    delete result.statusHistory
    delete result.loginCode
  }
  return result
}
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GET /api/catalog/classes?q=COM&term=Fall&page=1
router.get('/students/:id/history',allowRoles('lecturer','department_head','super_admin','training'),studentHistory)
router.get('/standing-alerts',allowRoles('super_admin','training'),async(req,res)=>{
  const {now}=await calendar()
  const students=await Student.find({standing:{$nin:['forced','voluntary']}},
    'code fullName admission standing resetBefore leaveStart statusHistory codeHistory').lean()
  const progress=await studyProgress(students)
  const alerts=[]
  for(const student of students){
    const {leaveWarning}=withStanding(student,now,progress.get(String(student._id)))
    if(leaveWarning)alerts.push({_id:student._id,code:student.code,fullName:student.fullName,leaveWarning})
  }
  res.json(alerts)
})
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
  const keys=model===Student&&!req.scope?[...search,'codeHistory.from']:search
  if(q)(filter.$and??=[]).push({$or:keys.map(f=>({[f]:new RegExp(escapeRegex(String(q)),'i')}))})
  const size = Math.min(Math.max(Number(limit) || 20, 1), 200)
  const skip = (Math.max(Number(page) || 1, 1) - 1) * size
  const [items, total] = await Promise.all([
    model.find(filter).sort({ [search[0]]: 1 }).skip(skip).limit(size).lean(),
    model.countDocuments(filter),
  ])
  const now=model===Student?(await calendar()).now:null
  const progress=model===Student?await studyProgress(items):null
  res.json({items:model===Student?items.map(s=>studentView(s,now,req.scope,progress)):model===Subject?items.map(s=>({...s,...attendancePolicy(s)})):items,total})
})

router.get('/students/:id', async (req, res) => {
  const student = await (req.scope ? Student.findOne({ $and:[{_id:req.params.id},req.scope.students] }) : Student.findById(req.params.id)).lean()
  if (!student) throw httpError(404, 'Không tìm thấy sinh viên')
  res.json(studentView(student,(await calendar()).now,req.scope,await studyProgress([student])))
})

router.use(allowRoles('super_admin', 'training'))

router.post('/students/:id/transfer',transfer)
router.patch('/students/:id/status',async(req,res)=>{
  const body=req.body??{}
  const {now}=await calendar()
  const result=await transaction(async session=>{
    const query=Student.findById(req.params.id)
    const student=await (session?query.session(session):query).lean()
    if(!student)throw httpError(404,'Không tìm thấy sinh viên')
    const progress=await studyProgress([student],session)
    const records=progress.get(String(student._id))
    const update=standingUpdate(student,body,now,records)
    const audit={by:req.user.username,at:new Date(),from:student.standing||'active',to:update.standing,
      reset:body.action==='reset',start:student.leaveStart,period:now}
    const changes={$set:update,$push:{statusHistory:audit}}
    if(update.code){
      if(await Student.exists({$or:[{code:update.code},{'codeHistory.from':update.code}]}).session(session))
        throw httpError(409,'Mã sinh viên đã được sử dụng')
      changes.$push.codeHistory={from:student.code,to:update.code,action:body.action,period:now,by:audit.by,at:audit.at}
      changes.$addToSet={usedCodes:{$each:[student.code,update.code]}}
    }
    const updated=await Student.findOneAndUpdate({_id:student._id,updatedAt:student.updatedAt},
      changes,{session,runValidators:true,returnDocument:'after'}).lean()
    if(!updated)throw httpError(409,'Hồ sơ đã thay đổi. Vui lòng tải lại.')
    return studentView(updated,now,null,progress)
  })
  res.json(result)
})

router.post('/:resource', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const fields=pickFields(model,req.body)
  if(model===Student){
    fields.admission=inputPeriod(req.body.admissionYear,req.body.admissionTerm,(await calendar()).now)
    if(await Student.exists({'codeHistory.from':String(fields.code).toUpperCase()}))throw httpError(409,'Mã sinh viên cũ đã được sử dụng')
  }
  if(model===CourseClass)await requirePeriod(fields.schoolYear,fields.term)
  if(model===Subject)checkPolicy(fields)
  res.status(201).json(await model.create(model===Subject?await subjectFields(fields):fields))
})

router.patch('/:resource/:id', async (req, res) => {
  const { model } = getResource(req.params.resource)
  const doc = await model.findById(req.params.id)
  if (!doc) throw httpError(404, 'Không tìm thấy')
  if(model===Student && req.body.code!==undefined && req.body.code!==doc.code)
    throw httpError(409,'Chỉ đổi mã qua chức năng xác nhận trong hồ sơ')
  const fields=await protectGroup(model,doc,pickFields(model,req.body))
  if(model===CourseClass){
    const {schoolYear=doc.schoolYear,term=doc.term}=fields
    if(schoolYear!==doc.schoolYear||term!==doc.term)await requirePeriod(schoolYear,term)
  }
  if(model===Subject)return res.json(await updateSubject(doc,fields,req.body.confirmPolicy===true))
  doc.set(fields)
  res.json(await doc.save())
})

router.delete('/:resource/:id', async (req, res) => {
  await removeItem(req.params.resource, req.params.id)
  res.status(204).end()
})

export default router
