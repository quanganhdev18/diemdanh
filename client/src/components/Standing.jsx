import {useState} from 'react'
import {terms} from '../period'
import {api} from '../api/http'
import {useWorkspace} from '../context/AuthContext'

const labels={active:'Đang học',reserved:'Bảo lưu',voluntary:'Thôi học tự nguyện',forced:'Thôi học bắt buộc'}
export function StandingLabel({student}) {
  return <>{labels[student.standing]}{student.elapsed>0 && ' · Kỳ '+student.elapsed}
    {student.leaveWarning && <div className="dropout-tag">{student.leaveWarning}</div>}</>
}
export default function Standing({student}) {
  const {canWrite,refresh}=useWorkspace()
  const [value,setValue]=useState(student.standing)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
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
    {canWrite && <form className="filters" onSubmit={e=>{e.preventDefault();save(Object.fromEntries(new FormData(e.currentTarget)))}}>
      <label>Trạng thái<select name="standing" value={value} onChange={e=>setValue(e.target.value)}>
        {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {value==='reserved' && <>
        <label>Kỳ bắt đầu<select required name="term" defaultValue={student.leaveStart!=null?terms[student.leaveStart%3]:''}>
          <option value="">Chọn kỳ</option>{terms.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Năm<input required type="number" name="year" min="1900" defaultValue={student.leaveStart?Math.floor(student.leaveStart/3):''}/></label>
      </>}
      <button disabled={busy||(student.canReset&&['active','reserved'].includes(value))}>Lưu trạng thái</button>
      {student.canReset && <button type="button" disabled={busy} onClick={()=>{
        if(window.confirm('Đặt lại tiến độ từ kỳ hiện tại và giữ lịch sử các kỳ trước?'))save({confirmReset:true})
      }}>Xác nhận đặt lại tiến độ</button>}
    </form>}
    {canWrite && student.statusHistory?.length>0 && <details><summary>Lịch sử trạng thái</summary>
      {student.statusHistory.map(h=><p key={h._id}>{new Date(h.at).toLocaleString('vi-VN')} · {h.by} · {labels[h.from]} → {labels[h.to]}{h.reset?' · Đặt lại tiến độ':''}</p>)}
    </details>}
    {error && <p role="alert">{error}</p>}
  </section>
}
