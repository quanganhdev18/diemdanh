import {terms} from './period.js'
import {httpError} from '../services/errors.js'

export const standings = ['active','reserved','voluntary','forced']
export function currentPeriod(now=new Date()) {
  const local=new Date(now.getTime()+7*3600000)
  return local.getUTCFullYear()*3+Math.floor(local.getUTCMonth()/4)
}

export function withStanding(student,now=currentPeriod()) {
  const standing=student.standing || 'active'
  const elapsed=standing==='reserved' && Number.isInteger(student.leaveStart) ? now-student.leaveStart+1 : 0
  return {...student,standing,elapsed,leaveWarning:elapsed>9?'Chờ xác nhận đặt lại tiến độ':
    elapsed===9?'Bảo lưu đến kỳ thứ 9':'',canReset:elapsed>9}
}

export function standingUpdate(student,input,now=currentPeriod()) {
  if(input.confirmReset===true){
    if(!withStanding(student,now).canReset) throw httpError(409,'Chưa quá 9 kỳ bảo lưu')
    return {standing:'active',leaveStart:null,resetBefore:now}
  }
  if(withStanding(student,now).canReset && ['active','reserved'].includes(input.standing))
    throw httpError(409,'Đã quá 9 kỳ. Cần xác nhận đặt lại tiến độ.')
  if(!standings.includes(input.standing)) throw httpError(400,'Trạng thái không hợp lệ')
  let leaveStart=null
  if(input.standing==='reserved'){
    leaveStart=Number(input.year)*3+terms.indexOf(input.term)
    if(!terms.includes(input.term)||!/^\d{4}$/.test(input.year)||leaveStart>now||leaveStart<(student.resetBefore||5700)){
      throw httpError(400,'Kỳ bắt đầu bảo lưu không hợp lệ')
    }
  }
  return {standing:input.standing,leaveStart}
}
