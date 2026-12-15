import {terms} from './period.js'
import {httpError} from '../services/errors.js'

export const standings = ['active','reserved','voluntary','forced']
export function currentPeriod(now=new Date()) {
  const local=new Date(now.getTime()+7*3600000)
  return local.getUTCFullYear()*3+Math.floor(local.getUTCMonth()/4)
}

export function inputPeriod(year,term,now) {
  const key=Number(year)*3+terms.indexOf(term)
  if(!terms.includes(term)||!/^\d{4}$/.test(year)||key<5700||key>now)
    throw httpError(400,'Học kỳ không hợp lệ hoặc ở tương lai')
  return key
}

// Count completed terms only. A return this term clears the inactivity warning immediately.
export function withStanding(student,now=currentPeriod(),records=[]) {
  const standing=student.standing||'active'
  const enrolled=['active','reserved'].includes(standing)
  const start=student.resetBefore??student.admission
  const elapsed=Number.isInteger(start)?Math.max(0,now-start):null
  const history=records.filter(r=>r.period<=now && (start==null||r.period>=start))
  const last=history.reduce((p,r)=>r.participated?Math.max(p,r.period):p,-Infinity)
  const baseline=Number.isFinite(last)?last+1:start??student.leaveStart
  const inactiveTerms=baseline==null?null:Math.max(0,now-baseline)
  const withdrawalWarning=enrolled && inactiveTerms>=3
  const passed=new Set(history.filter(r=>r.passed).map(r=>r.subject))
  const debts=[...new Set(history.filter(r=>r.period<now&&!passed.has(r.subject)).map(r=>r.subject))]
  const inCycle=h=>student.resetBefore==null||h.period>=student.resetBefore
  const extended=student.codeHistory?.some(h=>h.action==='continue'&&inCycle(h))
  const reserved=standing==='reserved'||extended||student.statusHistory?.some(h=>(h.to==='reserved'||h.from==='reserved'&&!h.reset)&&inCycle(h))
  const due=Boolean(enrolled && reserved && debts.length)
  const canReset=due && elapsed>=11
  const canContinue=due && elapsed>=9 && !canReset && !extended
  const warnings=[]
  if(canReset)warnings.push('Hết 11 kỳ · Chờ cấp mã mới để học lại từ đầu')
  if(canContinue)warnings.push('Hết 9 kỳ · Chờ đổi mã để học tiếp môn nợ')
  if(withdrawalWarning)warnings.push('Cảnh báo thôi học · '+inactiveTerms+' kỳ không tham gia học')
  return {...student,standing,elapsed,debts,inactiveTerms,withdrawalWarning,canContinue,canReset,
    leaveWarning:warnings.join(' · ')}
}

export function standingUpdate(student,input,now=currentPeriod(),records=[]) {
  if(input.confirmReset || input.action){
    const state=withStanding(student,now,records)
    const expected=state.canReset?'reset':state.canContinue?'continue':null
    if(!expected||expected!==input.action||input.confirm!==true)
      throw httpError(409,'Chưa đến hạn hoặc chưa xác nhận đúng thao tác đổi mã')
    const code=typeof input.newCode==='string'?input.newCode.trim().toUpperCase():''
    if(!/^PA\d{5}$/.test(code)||code===student.code||student.codeHistory?.some(h=>h.from===code))
      throw httpError(400,'Nhập mã PA và 5 chữ số chưa sử dụng')
    return {standing:'active',leaveStart:null,code,...(expected==='reset'?{resetBefore:now}:{})}
  }
  if(!standings.includes(input.standing))throw httpError(400,'Trạng thái không hợp lệ')
  const admission=input.admissionTerm!=null?inputPeriod(input.admissionYear,input.admissionTerm,now):student.admission
  if(student.admission!=null && admission!==student.admission)throw httpError(409,'Kỳ nhập học đầu tiên đã được ghi nhận')
  const state=withStanding({...student,admission},now,records)
  if(student.standing==='reserved' && admission==null && student.resetBefore==null && input.standing==='active')
    throw httpError(400,'Bổ sung học kỳ nhập học trước khi trở lại học')
  if((state.canReset||state.canContinue)&&input.standing==='active' && state.standing==='reserved')
    throw httpError(409,'Cần xác nhận cấp mã trước khi trở lại học')
  let leaveStart=null
  if(input.standing==='reserved'){
    leaveStart=inputPeriod(input.year,input.term,now)
    if(admission==null && student.resetBefore==null)throw httpError(400,'Cần bổ sung học kỳ nhập học')
    if(leaveStart<(student.resetBefore??admission))throw httpError(400,'Kỳ bảo lưu phải từ kỳ bắt đầu học')
  }
  return {standing:input.standing,leaveStart,...(admission!=null?{admission}:{})}
}
