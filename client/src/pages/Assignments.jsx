import EventGallery from '../components/EventGallery'
import { useEffect, useState } from 'react'
import { api, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import Modal from '../components/ui/Modal'

export default function Assignments({ departments = false }) {
  const {user,options,canWrite} = useWorkspace()
  const [version,setVersion] = useState(0)
  const [edit,setEdit] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const base = departments ? '/departments' : '/events'
  const list = useLoad(base,version,{keepPrevious:true})
  useEffect(() => {
    if (canWrite || departments) return
    const reload = () => {
      if (!document.hidden) setVersion(v=>v+1)
    }
    const timer = window.setInterval(reload,30000)
    window.addEventListener('focus',reload)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus',reload)
    }
  },[canWrite,departments])
  const head = user.role==='department_head'
  const manage = canWrite || (head && !departments)
  const lecturers = useLoad(manage ? '/lecturers' : null,version)
  const heads = useLoad(canWrite ? '/department-heads' : null,version)
  const label = departments ? 'Bộ môn' : manage ? 'Sự kiện' : 'Sự kiện được giao'
  async function send(path,method,body) {
    setError(''); setBusy(true)
    try { await api(path,{method,body}); setEdit(null); setVersion(v=>v+1) }
    catch(err){ setError(err.message) } finally { setBusy(false) }
  }
  function save(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if(departments) {body.majors = form.getAll('majors');body.lecturers=form.getAll('lecturers')}
    send(base+(edit._id?'/'+edit._id:''),edit._id?(departments?'PUT':'PATCH'):'POST',body)
  }
  const person = id => {
    if (heads.loading) return 'Đang tải…'
    const assigned = heads.data?.find(h=>h._id===id)
    return assigned ? [assigned.fullName, assigned.username].filter(Boolean).join(' · ') : id ? 'Không tìm thấy tài khoản đang hoạt động' : 'Chưa phân công'
  }
  return <><div className="page-head"><h1>{label}</h1>
    {!canWrite && <button disabled={list.loading || busy} onClick={()=>setVersion(v=>v+1)}>Làm mới</button>}
    {manage && <button className="primary" onClick={()=>{setError('');setEdit({})}}>＋ Thêm {label.toLowerCase()}</button>}</div>
    {(list.error || heads.error || (!edit && error)) && <p role="alert">{list.error || heads.error || error}</p>}
    {list.loading && <p>Đang tải…</p>}{list.data?.length===0 && <p className="empty">Chưa có {label.toLowerCase()}</p>}
    {list.data?.map(item=><section className="panel" key={item._id}><div className="page-head"><h2>{item.name}</h2>
    {manage && <button onClick={()=>{setError('');setEdit(item)}}>Phân công</button>}</div>
    <p>Phụ trách · {canWrite ? person(departments?item.head:item.assignee) : [user.fullName,user.username].filter(Boolean).join(' · ')}</p>
    {!departments && manage && <p>Giảng viên · {lecturers.data?.find(l=>l._id===item.lecturer)?.username || 'Chưa phân công'}</p>}
    {departments && <p>Giảng viên · {lecturers.data?.filter(l=>item.lecturers?.includes(l._id)).map(l=>l.fullName||l.username).join(', ')||'—'}</p>}
    {departments ? <p>Chuyên ngành · {options.majors.filter(m=>item.majors.includes(m._id)).map(m=>m.name).join(', ') || '—'}</p> :
      <EventGallery user={user} event={item} version={version} refresh={()=>setVersion(v=>v+1)}/>}</section>)}
    {edit && <Modal title={edit._id?'Phân công':'Thêm '+label.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      {(!edit._id || departments || head) && <label>Tên {label.toLowerCase()}<input name="name" required defaultValue={edit.name}/></label>}
      {head ? <label>Giảng viên<select name="lecturer" required defaultValue={edit.lecturer||''}>
        <option value="">Chọn giảng viên</option>{lecturers.data?.map(l=><option key={l._id} value={l._id}>{l.fullName||l.username}</option>)}
      </select>{lecturers.error}</label> : <label>Trưởng bộ môn<select name={departments?'head':'assignee'} required={!departments} defaultValue={edit.head || edit.assignee || ''}>
      <option value="">{departments?'Chưa phân công':'Chọn người phụ trách'}</option>{heads.data?.map(h=><option key={h._id} value={h._id}>{[h.fullName,h.username].filter(Boolean).join(' · ')}</option>)}</select></label>}
      {departments && <fieldset><legend>Giảng viên</legend>{lecturers.data?.map(l=><label className="switch" key={l._id}>
        <input type="checkbox" name="lecturers" value={l._id} defaultChecked={edit.lecturers?.includes(l._id)}/>{l.fullName||l.username}</label>)}{lecturers.error||(!lecturers.data?.length && 'Chưa có tài khoản giảng viên')}</fieldset>}
      {departments && <fieldset><legend>Chuyên ngành</legend>{options.majors.map(m=><label className="switch" key={m._id}>
      <input name="majors" type="checkbox" value={m._id} defaultChecked={edit.majors?.includes(m._id)}/>{m.name}</label>)}</fieldset>}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || (departments && !lecturers.data)}>Lưu</button></form></Modal>}</>
}
