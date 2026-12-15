import Setting from '../models/Setting.js'
import CourseClass from '../models/CourseClass.js'
import {terms,periodKey} from '../rules/period.js'
import {httpError} from './errors.js'

const same=(a,b)=>a.schoolYear===b.schoolYear && a.term===b.term

export function missingPeriods(existing,classes){
  const missing=[]
  for(const {schoolYear,term} of classes){
    const p={schoolYear,term}
    if(!terms.includes(term)||!/^\d{4}-\d{4}$/.test(schoolYear))continue
    if(!existing.some(c=>same(c,p))&&!missing.some(c=>same(c,p)))missing.push(p)
  }
  return missing
}

// Add dates only through the calendar editor or an explicit sample seed.
export async function syncClassPeriods(){
  const classes=await CourseClass.aggregate([{$group:{_id:{schoolYear:'$schoolYear',term:'$term'}}}])
  const {periods=[]}=await Setting.findOne({key:'system'})
  for(const p of missingPeriods(periods,classes.map(c=>c._id))){
    await Setting.updateOne({key:'system',periods:{$not:{$elemMatch:p}}},{$push:{periods:p}})
  }
}

export async function requirePeriod(schoolYear,term,session=null){
  if(typeof schoolYear!=='string'||!terms.includes(term))throw httpError(400,'Chọn học kỳ đã khai báo')
  const query=Setting.findOne({key:'system'})
  const doc=await (session?query.session(session):query)
  const found=doc?.periods?.find(p=>same(p,{schoolYear,term}))
  if(!found?.start||!found.end)throw httpError(400,'Cần khai báo thời gian học kỳ trong mục Học kỳ trước khi thêm lớp hoặc import')
}

export function samplePeriods(classes){
  return missingPeriods([],classes).map(p=>{
    const key=periodKey(p.schoolYear,p.term)
    const year=Math.floor(key/3),month=key%3*4
    const date=(offset,day)=>new Date(Date.UTC(year,month+offset,day)).toISOString().slice(0,10)
    const start=date(0,1),end=date(4,0)
    return {...p,start,end,block1:{start,end:date(2,0)},block2:{start:date(2,1),end}}
  })
}

export async function seedPeriods(classes,session){
  const settings=await Setting.findOne({key:'system'}).session(session)
  const periods=settings?.periods??[]
  for(const p of samplePeriods(classes)){
    const saved=periods.find(c=>same(c,p))
    if(saved?.start||saved?.end)continue
    if(periods.some(c=>c.start<=p.end&&p.start<=c.end)){
      if(!saved)periods.push({schoolYear:p.schoolYear,term:p.term})
    }else if(saved)Object.assign(saved,p)
    else periods.push(p)
  }
  await Setting.updateOne({key:'system'},{$set:{periods}},{session,upsert:true})
}
