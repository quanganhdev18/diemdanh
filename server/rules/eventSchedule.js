import {httpError} from '../services/errors.js'

const labels={planned:'Chưa tổ chức',ongoing:'Đang tổ chức',completed:'Hoàn thành',cancelled:'Đã hủy'}

export function vietnamMinute(now=new Date()){
  return new Date(now.getTime()+7*3600000).toISOString().slice(0,16)
}

function validMinute(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return false
  const date=new Date(value+':00+07:00')
  return Number.isFinite(date.getTime())&&vietnamMinute(date)===value
}

export function scheduleFields(body,previous={}){
  if(!('startsAt' in body||'endsAt' in body)){
    if(previous.startsAt&&'eventDate' in body&&body.eventDate!==previous.eventDate)
      throw httpError(400,'Hãy cập nhật cả giờ bắt đầu và kết thúc')
    return {}
  }
  const {startsAt,endsAt}=body
  if(!validMinute(startsAt)||!validMinute(endsAt)||startsAt>=endsAt)
    throw httpError(400,'Cần giờ bắt đầu hợp lệ và giờ kết thúc sau giờ bắt đầu')
  return {startsAt,endsAt,eventDate:startsAt.slice(0,10)}
}

export function eventState(event,minute=vietnamMinute()){
  const {state='planned',startsAt,endsAt,planState}=event
  if(!startsAt||!endsAt||state==='cancelled')return state
  if(minute<startsAt)return 'planned'
  if(planState!=='approved')return 'planned'
  return minute>=endsAt?'completed':'ongoing'
}

export function transitionMessage(from,to,minute){
  return labels[from]+' → '+labels[to]+' · '+minute.slice(11)+' · '+minute.slice(0,10).split('-').reverse().join('/')
}
