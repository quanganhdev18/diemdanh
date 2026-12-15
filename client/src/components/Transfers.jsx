import {useState} from 'react'
import {useWorkspace} from '../context/AuthContext'
import {api} from '../api/http'
import DataTable from './ui/DataTable'

export default function Transfers({student}){
  const {options,refresh,canWrite}=useWorkspace()
  const [major,setMajor]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  if(!canWrite)return null
  const current=options.groups.find(g=>g._id===student.group)
  async function move(e){
    e.preventDefault()
    const body=Object.fromEntries(new FormData(e.currentTarget))
    const target=options.groups.find(g=>g._id===body.group)
    if(!window.confirm('Chuyển '+student.code+' sang '+target.code+'? Các lớp môn, điểm và điểm danh sẽ được giữ nguyên.'))return
    setBusy(true)
    try{await api('/catalog/students/'+student._id+'/transfer',{method:'POST',body});refresh()}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <section className="panel"><h2>Chuyển lớp và chuyên ngành</h2>
    <p>Hiện tại · {options.majors.find(m=>m._id===current?.major)?.name||'Chưa có chuyên ngành'} · {current?.code||'Chưa có lớp'}</p>
    <form className="filters" onSubmit={move}>
      <label>Chuyên ngành đích<select required value={major} onChange={e=>setMajor(e.target.value)}>
        <option value="">Chọn chuyên ngành</option>{options.majors.map(m=><option key={m._id} value={m._id}>{m.name}</option>)}
      </select></label>
      <label>Lớp đích<select name="group" required key={major} disabled={!major}>
        <option value="">Chọn lớp</option>{options.groups.filter(g=>g.major===major&&g._id!==student.group).map(g=><option key={g._id} value={g._id}>{g.code}</option>)}
      </select></label>
      <label>Lý do<input name="reason" maxLength={300}/></label><button disabled={busy||!major}>Chuyển lớp</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <h3>Lịch sử chuyển lớp</h3>
    <DataTable rows={[...(student.moves||[])].reverse()} columns={[
      ['Thời điểm',r=>new Date(r.at).toLocaleString('vi-VN')],['Từ lớp','from'],['Chuyên ngành cũ','fromMajor'],
      ['Đến lớp','to'],['Chuyên ngành mới','toMajor'],['Người thực hiện','by'],['Lý do','reason']]}/>
  </section>
}
