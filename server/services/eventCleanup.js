import mongoose from 'mongoose'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import Notification from '../models/Notification.js'
import User from '../models/User.js'
import {dateInVietnam,digest} from './importHistory.js'
import {httpError} from './errors.js'
import {removeBlobs} from './eventZip.js'

export function due(event,today=dateInVietnam()){
  if(!['completed','cancelled'].includes(event.state)||!/^\d{4}-\d\d-\d\d$/.test(event.eventDate))return false
  const [year,month,day]=event.eventDate.split('-').map(Number)
  const start=new Date(Date.UTC(year,month-1,day))
  if(start.toISOString().slice(0,10)!==event.eventDate)return false
  const last=new Date(Date.UTC(year,month+18,0))
  last.setUTCDate(Math.min(day,last.getUTCDate()))
  return last.toISOString().slice(0,10)<=today
}

async function candidates(id,session=null){
  const events=await AcademicEvent.find(id?{_id:id,deletedAt:null}:{deletedAt:null,state:{$in:['completed','cancelled']}})
    .select('name state eventDate updatedAt').session(session).lean()
  if(id&&!events.length)throw httpError(404,'Không tìm thấy sự kiện')
  const eligible=events.filter(event=>due(event))
  if(!eligible.length)return []
  const files=await EventArchive.aggregate([
    {$match:{event:{$in:eligible.map(e=>e._id)}}},
    {$project:{event:1,gridId:1,bytes:{$ifNull:['$sizeBytes',{$binarySize:'$data'}]}}}
  ]).session(session)
  const byEvent=Map.groupBy(files,f=>String(f.event))
  return eligible.flatMap(({_id,name,eventDate,updatedAt})=>{
    const group=byEvent.get(String(_id))
    if(!group)return []
    const revision=digest([updatedAt,eventDate,group.map(f=>String(f._id)).sort()])
    return [{_id,name,eventDate,revision,count:group.length,bytes:group.reduce((n,f)=>n+f.bytes,0),
      ...(id?{group}:{})}]
  })
}

export async function remindCleanup(){
  const items=await candidates()
  const admins=await User.distinct('_id',{role:'super_admin',isLocked:false})
  await Notification.deleteMany({type:'cleanup',$or:[{event:{$nin:items.map(e=>e._id)}},{recipient:{$nin:admins}}]})
  for(const event of items)for(const recipient of admins){
    const key={recipient,event:event._id,type:'cleanup'}
    await Notification.updateOne(key,{$setOnInsert:{...key,createdAt:new Date(),message:'Đến hạn dọn ZIP sau 18 tháng · '+event.name+' · '+event.eventDate}},
      {upsert:true,timestamps:false}).exec()
  }
}

export async function deleteZips(event,session,files){
  const group=files??await EventArchive.find({event}).select('_id gridId').session(session).lean()
  if(!group.length)return
  const ids=group.map(file=>file._id)
  await AcademicEvent.updateOne({_id:event},{$addToSet:{cleanedFiles:{$each:ids}}},{session})
  await removeBlobs(group.map(file=>file.gridId).filter(Boolean),session)
  await EventArchive.deleteMany({event,_id:{$in:ids}},{session})
}

export function registerCleanup(router,admin){
  router.get('/events/cleanup',admin,async(req,res)=>{
    res.set('Cache-Control','private, no-store').json(await candidates())
  })
  router.post('/events/:id/cleanup',admin,async(req,res)=>{
    await mongoose.connection.transaction(async session=>{
      const [item]=await candidates(req.params.id,session)
      if(!item||req.body?.revision!==item.revision)throw httpError(409,'Danh sách ZIP đã thay đổi hoặc chưa đến hạn. Hãy tải lại.')
      await deleteZips(item._id,session,item.group)
      await Notification.deleteMany({event:item._id,type:'cleanup'},{session})
    })
    res.json({deleted:true})
  })
}
