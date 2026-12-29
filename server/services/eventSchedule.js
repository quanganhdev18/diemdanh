import User from '../models/User.js'
import mongoose from 'mongoose'
import AcademicEvent from '../models/AcademicEvent.js'
import {eventState,transitionMessage,vietnamMinute} from '../rules/eventSchedule.js'
import {eventNotice} from './notices.js'

export async function notifyTransition(item,from,session,minute=vietnamMinute()){
  if(item.state===from)return
  const managers=await User.distinct('_id',{role:{$in:['super_admin','training']},isLocked:false}).session(session)
  const recipients=[item.assignee,item.lecturer,...managers]
  await eventNotice(item,recipients,transitionMessage(from,item.state,minute),session)
}

// Compare the schedule and current state in the write so two workers cannot notify twice.
export async function syncEvent(item,session,minute=vietnamMinute()){
  const state=eventState(item,minute)
  if(!item.startsAt||item.state===state)return item
  const updated=await AcademicEvent.findOneAndUpdate({
    _id:item._id,deletedAt:null,state:item.state,planState:item.planState,
    startsAt:item.startsAt,endsAt:item.endsAt,updatedAt:item.updatedAt
  },{$set:{state}},{session,returnDocument:'after'})
  if(!updated)return null
  await notifyTransition(updated,item.state,session,minute)
  return updated
}

export async function syncSchedules(minute=vietnamMinute()){
  const due=await AcademicEvent.find({
    deletedAt:null,planState:'approved',startsAt:{$lte:minute},endsAt:{$exists:true},
    $or:[{state:'planned'},{state:'ongoing',endsAt:{$lte:minute}}]
  }).select('state planState startsAt endsAt updatedAt').lean()
  for(const item of due)await mongoose.connection.transaction(session=>syncEvent(item,session,minute))
}

export function startSchedules(){
  let busy=false
  async function run(){
    if(busy)return
    busy=true
    try{await syncSchedules()}
    catch(error){console.error('Lỗi cập nhật lịch sự kiện',error.message)}
    finally{busy=false}
  }
  run()
  setInterval(run,15000).unref()
}
