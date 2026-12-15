import {useState} from 'react'
import {terms,period} from '../period'
import {api} from '../api/http'
import {useWorkspace} from '../context/AuthContext'

const labels={active:'Đang học',reserved:'Bảo lưu',voluntary:'Thôi học tự nguyện',forced:'Thôi học bắt buộc'}
const periodName=p=>terms[p%3]+' '+Math.floor(p/3)
function HistoryPeriod({admission=false,original}){
  const {options}=useWorkspace()
  const [selected,setSelected]=useState(original!=null?periodName(original):'')
  const [term,year]=selected.split(' ')
  const labels=(options?.periods??[]).map(p=>period(p.schoolYear,p.term))
  if(original!=null&&!labels.includes(periodName(original)))labels.push(periodName(original))
  return <label>{admission?'Học kỳ nhập học':'Kỳ bắt đầu bảo lưu'}
    <select required value={selected} onChange={e=>setSelected(e.target.value)}>
      <option value="">Chọn kỳ</option>{labels.map(label=><option key={label}>{label}</option>)}
    </select>
    <input type="hidden" name={admission?'admissionTerm':'term'} value={term||''}/>
    <input type="hidden" name={admission?'admissionYear':'year'} value={year||''}/>
  </label>
}
export function AdmissionFields(){
  return <HistoryPeriod admission/>
}
export function StandingLabel({student}) {
  return <>{labels[student.standing]}{student.elapsed!=null && ' · Đã qua '+student.elapsed+' kỳ'}
    {student.admission==null && <div>Chưa có kỳ nhập học</div>}
    {student.leaveWarning && <div className="dropout-tag">{student.leaveWarning}</div>}</>
}
export default function Standing({student}) {
  const {canWrite,refresh}=useWorkspace()
  const [value,setValue]=useState(student.standing)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const action=student.canReset?'reset':student.canContinue?'continue':null
  async function save(body){
    setBusy(true)
    setError('')
    try {
      await api('/catalog/students/'+student._id+'/status',{method:'PATCH',body})
      refresh()
    } catch(err){setError(err.message)} finally{setBusy(false)}
  }
  return <section className="panel">
    <h2><StandingLabel student={student}/></h2>
    {student.admission!=null && <p>Nhập học · {periodName(student.admission)}</p>}
    {student.resetBefore!=null && <p>Học lại từ đầu · {periodName(student.resetBefore)}</p>}
    {canWrite && student.debts?.length>0 && <p>Môn chưa đạt trong các kỳ trước · {student.debts.join(', ')}</p>}
    {canWrite && action && <form className="filters" onSubmit={e=>{
      e.preventDefault()
      const newCode=new FormData(e.currentTarget).get('newCode').trim().toUpperCase()
      const description=action==='reset'?'Học lại từ đầu, lưu lịch sử cũ.':'Tiếp tục học môn nợ, giữ kết quả đã đạt.'
      if(window.confirm('Đổi '+student.code+' thành '+newCode+'? '+description))save({action,newCode,confirm:true})
    }}>
      <label>Mã sinh viên mới<input name="newCode" required pattern="[Pp][Aa][0-9]{5}" placeholder="PA00001"/></label>
      <button className="primary" disabled={busy}>{action==='reset'?'Cấp mã mới và học lại từ đầu':'Đổi mã để học tiếp môn nợ'}</button>
    </form>}
    {canWrite && <form className="filters" onSubmit={e=>{e.preventDefault();save(Object.fromEntries(new FormData(e.currentTarget)))}}>
      {student.admission==null && <AdmissionFields/>}
      <label>Trạng thái<select name="standing" value={value} onChange={e=>setValue(e.target.value)}>
        {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {value==='reserved' && <HistoryPeriod original={student.leaveStart}/>}
      <button disabled={busy||!!(action&&value==='active'&&student.standing==='reserved')}>Lưu trạng thái</button>
    </form>}
    {canWrite && student.codeHistory?.length>0 && <details open><summary>Lịch sử thay đổi mã sinh viên</summary>
      {student.codeHistory.map(h=><p key={h._id}>{h.from} → {h.to} · {h.action==='reset'?'Học lại từ đầu':'Học tiếp môn nợ'} · {periodName(h.period)} · {h.by} · {new Date(h.at).toLocaleString('vi-VN')}</p>)}
    </details>}
    {canWrite && student.statusHistory?.length>0 && <details><summary>Lịch sử trạng thái</summary>
      {student.statusHistory.map(h=><p key={h._id}>{new Date(h.at).toLocaleString('vi-VN')} · {h.by} · {labels[h.from]} → {labels[h.to]}{h.reset?' · Đặt lại tiến độ':''}</p>)}
    </details>}
    {error && <p role="alert">{error}</p>}
  </section>
}
