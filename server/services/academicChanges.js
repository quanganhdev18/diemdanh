import mongoose from 'mongoose'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Department from '../models/Department.js'
import Major from '../models/Major.js'
import Subject from '../models/Subject.js'
import Setting from '../models/Setting.js'
import {httpError} from './errors.js'
import {periodKey,terms} from '../rules/period.js'
import {currentPeriod} from '../rules/standing.js'
import {checkedDate,dateInVietnam} from './importHistory.js'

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
  return {periods,current,now:current?periodKey(current.schoolYear,current.term):currentPeriod()}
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
  const key=fields.department??previous?.department
  if(!shared&&key&&!mongoose.isObjectIdOrHexString(key))throw httpError(400,'Ngành không hợp lệ')
  const owner=await Department.findOne(shared?{code:'CB'}:key?{_id:key}:{majors:ids[0]})
  if(!owner)throw httpError(400,shared?'Chưa khởi tạo Bộ môn Cơ bản':'Chọn ngành phụ trách')
  return {...fields,majors:ids,major:ids[0],department:owner._id,shared}
}

export async function transfer(req,res){
  const {group,reason}=req.body??{}
  if(!mongoose.isObjectIdOrHexString(group))throw httpError(400,'Chọn lớp đích')
  const student=await Student.findById(req.params.id).lean()
  if(!student)throw httpError(404,'Không tìm thấy sinh viên')
  if(String(student.group)===String(group).toLowerCase())throw httpError(409,'Sinh viên đã ở lớp này')
  const lookup=id=>StudentGroup.findById(id).populate('major','name').lean()
  const [from,to]=await Promise.all([lookup(student.group),lookup(group)])
  if(!to?.major)throw httpError(400,'Lớp đích chưa có chuyên ngành')
  const move={from:from?.code,to:to.code,fromMajor:from?.major?.name,toMajor:to.major.name,
    fromGroup:student.group,toGroup:to._id,by:req.user.username,at:new Date(),reason:String(reason||'').trim()}
  // One atomic change. All enrollments, grades and attendance reference the same student ID.
  const updated=await Student.findOneAndUpdate({_id:student._id,group:student.group??null},
    {$set:{group:to._id},$push:{moves:move}},{returnDocument:'after',runValidators:true})
  if(!updated)throw httpError(409,'Lớp đã thay đổi. Hãy tải lại hồ sơ.')
  res.json(updated)
}

export async function protectGroup(model,doc,fields){
  if(model===Student && 'group' in fields && String(fields.group??'')!==String(doc.group??'')){
    throw httpError(409,'Dùng chức năng chuyển lớp trong hồ sơ sinh viên')
  }
  if(model===StudentGroup && doc.major && 'major' in fields && String(fields.major)!==String(doc.major)
      && await Student.exists({group:doc._id}))throw httpError(409,'Chuyển sinh viên sang lớp mới trước khi đổi chuyên ngành của lớp')
  if(model===Subject)return subjectFields(fields,doc)
  return fields
}
