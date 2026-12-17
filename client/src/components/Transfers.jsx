import {historyActor} from '../historyActor'
import {useState} from 'react'
import {useWorkspace} from '../context/AuthContext'
import {api} from '../api/http'
import DataTable from './ui/DataTable'

export default function Transfers({student,rows}){
  const {options,refresh,canWrite}=useWorkspace()
  const [major,setMajor]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  if(!canWrite)return null
  const current=options.classes.find(c=>c._id===major)
  async function move(e){
    e.preventDefault()
    const body=Object.fromEntries(new FormData(e.currentTarget))
    if(!window.confirm('Xác nhận chuyển và giữ lịch sử điểm danh?'))return
    setBusy(true)
    try{await api('/catalog/students/'+student._id+'/transfer',{method:'POST',body});refresh()}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <section className="panel"><h2>Chuyển lớp và chuyên ngành</h2>
    <p>Hiện tại · {options.majors.find(m=>m._id===student.major)?.name||'Chưa có chuyên ngành'} · {student.cohort}</p>
    <form className="filters" onSubmit={move}>
      <label>Thao tác<select name="fromClass" value={major} onChange={e=>setMajor(e.target.value)}>
        <option value="">Chuyển chuyên ngành</option>{rows.map(r=><option key={r.classId} value={r.classId}>Chuyển từ {r.className} · {r.period} · Block {r.block||'—'}</option>)}
      </select></label>
      {current?<label>Mã lớp đích<select name="toClass" required key={major}>
        <option value="">Chọn mã lớp</option>{options.classes.filter(c=>c._id!==major&&['subject','term','schoolYear','block'].every(k=>c[k]===current[k])).map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
      </select></label>:<label>Chuyên ngành đích<select name="major" required><option value="">Chọn chuyên ngành</option>{options.majors.filter(m=>m._id!==student.major).map(m=><option key={m._id} value={m._id}>{m.name}</option>)}</select></label>}
      <label>Lý do<input name="reason" maxLength={300}/></label><button disabled={busy}>Xác nhận</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <h3>Lịch sử chuyển lớp</h3>
    <DataTable rows={[...(student.moves||[])].reverse()} columns={[
      ['Thời điểm',r=>new Date(r.at).toLocaleString('vi-VN')],['Từ lớp','from'],['Chuyên ngành cũ','fromMajor'],
      ['Đến lớp','to'],['Chuyên ngành mới','toMajor'],['Người thực hiện',historyActor],['Lý do','reason']]}/>
  </section>
}
