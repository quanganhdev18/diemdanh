import {historyActor} from './historyActor.js'
import mongoose from 'mongoose'
import Student from '../models/Student.js'
import Enrollment from '../models/Enrollment.js'
import CourseClass from '../models/CourseClass.js'
import Department from '../models/Department.js'
import Major from '../models/Major.js'
import Subject from '../models/Subject.js'
import Setting from '../models/Setting.js'
import {httpError} from './errors.js'
import {periodKey,terms} from '../rules/period.js'
import {checkedDate,dateInVietnam} from './importHistory.js'

// Only backfill unassigned profiles. Keep archived group IDs for historical lookups.
export async function backfillStudentMajors(){
  const {default:StudentGroup}=await import('../models/StudentGroup.js')
  for(const g of await StudentGroup.find({major:{$ne:null}}).lean()){
    const cohort=/^K\d{2,4}$/.test(g.cohort)?g.cohort:/^[A-Z]{2}\d{5}$/.test(g.code)?'K'+g.code.slice(2,4):null
    await Student.updateMany({group:g._id,major:null},{$set:{major:g.major}})
    if(cohort)await Student.updateMany({group:g._id,cohort:null},{$set:{cohort}})
  }
}

export function periodForDate(periods,today){
  let latest
  for(const p of periods){
    if(!p.start || !p.end || p.start>today)continue
    if(today<=p.end)return p
    if(!latest || p.end>latest.end)latest=p
  }
  return latest
}

export async function calendar(){
  const {periods=[]}=await Setting.findOne({key:'system'})??{}
  const today=dateInVietnam()
  periods.sort((a,b)=>periodKey(b.schoolYear,b.term)-periodKey(a.schoolYear,a.term))
  const current=periodForDate(periods,today)
  return {periods,current}
}
export function validatePeriod(input){
  const {schoolYear,term,start,end,block1,block2}=input??{}
  if(typeof schoolYear!=='string'||!terms.includes(term)||!/^\d{4}-\d{4}$/.test(schoolYear)||Number(schoolYear.slice(0,4))+1!==Number(schoolYear.slice(5)))throw httpError(400,'Thông tin học kỳ không hợp lệ')
  if(checkedDate(start)>=checkedDate(end))throw httpError(400,'Học kỳ phải có ngày kết thúc sau ngày bắt đầu')
  for(const [i,block] of [block1,block2].entries()){
    if(!block?.start||!block.end)throw httpError(400,'Cần nhập đủ ngày bắt đầu và kết thúc Block '+(i+1))
    const from=checkedDate(block.start),to=checkedDate(block.end)
    if(from>to || from<start || to>end)throw httpError(400,'Ngày của Block '+(i+1)+' phải đúng thứ tự và nằm trong học kỳ')
  }
  if(block1.start!==start)throw httpError(400,'Block 1 phải bắt đầu cùng ngày với học kỳ')
  if(block2.end!==end)throw httpError(400,'Block 2 phải kết thúc cùng ngày với học kỳ')
  if(block1.end>=block2.start)throw httpError(400,'Block 2 phải bắt đầu sau ngày kết thúc Block 1')
  return {schoolYear,term,start,end,block1:{start,end:block1.end},block2:{start:block2.start,end}}
}
export async function savePeriod(req,res){
  const value=validatePeriod(req.body)
  const {schoolYear,term,start,end}=value
  const periods=await mongoose.connection.transaction(async session=>{
    const doc=await Setting.findOne({key:'system'}).session(session)
    const list=doc.periods.filter(p=>p.schoolYear!==schoolYear||p.term!==term)
    if(list.some(p=>p.start<=end&&start<=p.end))throw httpError(409,'Ngày trùng học kỳ khác')
    doc.periods=[...list,value]
    await doc.save({session})
    return doc.periods
  })
  res.json(periods)
}

export async function subjectFields(fields,previous){
  const ids=fields.majors??(fields.major?[fields.major]:previous?.majors?.length?previous.majors:previous?.major?[previous.major]:[])
  if(!Array.isArray(ids)||!ids.length||!ids.every(v=>mongoose.isObjectIdOrHexString(v))||
    await Major.countDocuments({_id:{$in:ids}})!==ids.length)throw httpError(400,'Chọn chuyên ngành hợp lệ')
  if(fields.shared!==undefined && typeof fields.shared!=='boolean')throw httpError(400,'Loại môn không hợp lệ')
  const shared=fields.shared??previous?.shared??false
  const owner=await Department.findOne(shared?{code:'CB'}:{majors:ids[0]})
  if(!owner)throw httpError(400,shared?'Chưa khởi tạo Bộ môn Cơ bản':'Chuyên ngành đầu tiên chưa thuộc bộ môn nào')
  return {...fields,majors:ids,major:ids[0],department:owner._id,shared}
}

export async function transfer(req,res){
  const {major,reason,fromClass,toClass}=req.body??{}
  const result=await mongoose.connection.transaction(async session=>{
    const s=await Student.findById(req.params.id).session(session)
    if(!s)throw httpError(404,'Không tìm thấy sinh viên')
    const move={...historyActor(req.user),at:new Date(),reason:String(reason||'').trim()}
    if(fromClass||toClass){
      const from=await CourseClass.findById(fromClass).session(session)
      const to=await CourseClass.findById(toClass).session(session)
      if(!from||!to||fromClass===toClass||['subject','schoolYear','term','block'].some(k=>String(from[k])!==String(to[k])))
        throw httpError(400,'Chọn hai mã lớp cùng môn, kỳ và Block')
      const change=await Enrollment.updateOne({student:s._id,class:fromClass},{$set:{class:toClass}},{session})
      if(!change.matchedCount)throw httpError(409,'Không thuộc lớp nguồn')
      Object.assign(move,{from:from.name,to:to.name,kind:'class'})
    }else{
      const target=await Major.findById(major).session(session)
      if(!target||String(s.major)===major)throw httpError(400,'Chọn chuyên ngành khác')
      const old=await Major.findById(s.major).session(session)
      Object.assign(move,{fromMajor:old?.name,toMajor:target.name,kind:'major'})
      s.major=target._id
    }
    s.moves.push(move)
    return s.save({session})
  })
  res.json(result)
}

export async function protectGroup(model,doc,fields){
  if(model===Student&&doc.major&&fields.major&&String(fields.major)!==String(doc.major))
    throw httpError(409,'Dùng chức năng chuyển chuyên ngành trong hồ sơ')
  if(model===Subject)return subjectFields(fields,doc)
  return fields
}
