import {useState} from 'react'
import {Link} from 'react-router-dom'
import {useWorkspace} from '../context/AuthContext'
import {api,query,useLoad} from '../api/http'

export default function PreviousCode({student}){
  const {canWrite,refresh,version}=useWorkspace()
  const [input,setInput]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const linked=Boolean(student.previousCode)
  const code=student.previousCode||input.trim().toUpperCase()
  const valid=/^[A-Z]{2}\d{5}$/.test(code)&&code!==student.code
  const lookup=useLoad(canWrite&&valid?'/catalog/students?'+query({code,limit:1}):null,version)
  if(!canWrite)return null
  const old=lookup.data?.items.find(s=>s.code===code)
  const describe=s=>[s.code,s.fullName,s.cohort].filter(Boolean).join(' · ')
  async function save(e){
    e.preventDefault()
    if(!old||!window.confirm((linked?'Gỡ liên kết':'Liên kết')+' giữa hai hồ sơ?\n'+describe(old)+'\n'+describe(student)))return
    setBusy(true)
    setError('')
    try{
      await api('/catalog/students/'+student._id+'/previous-code'+(linked?'?'+query({code}):''),linked?{method:'DELETE'}:{method:'PUT',body:{code}})
      refresh()
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <section className="panel">
    <h2>Liên kết mã sinh viên cũ</h2>
    <p>Hồ sơ hiện tại · {describe(student)}</p>
    {student.nextCode&&<p>Mã tiếp theo · {student.nextCode}</p>}
    <p>Liên kết để xem chung lịch sử. Số buổi vắng và lượt bù vẫn tính riêng theo từng lớp.</p>
    <form onSubmit={save}>
      {!linked&&<label>Mã sinh viên cũ<input required maxLength={7} placeholder="PA12345" value={input} onChange={e=>{setInput(e.target.value.toUpperCase());setError('')}}/></label>}
      {code===student.code&&<p role="alert">Mã cũ phải khác mã hiện tại.</p>}
      {lookup.loading&&<p>Đang tìm hồ sơ…</p>}
      {lookup.data&&!old&&<p>Không tìm thấy hồ sơ mã cũ.</p>}
      {old&&<p>Hồ sơ cũ · <Link to={'/students/'+old._id}>{describe(old)}</Link></p>}
      {!linked&&old?.nextCode&&<p role="alert">Mã này đã liên kết với {old.nextCode}.</p>}
      {(error||lookup.error)&&<p role="alert">{error||lookup.error}</p>}
      <button disabled={busy||!old||(!linked&&!!old.nextCode)}>{linked?'Gỡ liên kết':'Liên kết mã cũ'}</button>
    </form>
  </section>
}
