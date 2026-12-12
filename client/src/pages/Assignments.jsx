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
  const heads = useLoad(canWrite ? '/department-heads' : null,version)
  const label = departments ? 'Bộ môn' : canWrite ? 'Sự kiện' : 'Sự kiện được giao'
  async function send(path,method,body) {
    setError(''); setBusy(true)
    try { await api(path,{method,body}); setEdit(null); setVersion(v=>v+1) }
    catch(err){ setError(err.message) } finally { setBusy(false) }
  }
  function save(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if(departments) body.majors = form.getAll('majors')
    send(base+(edit._id?'/'+edit._id:''),edit._id?(departments?'PUT':'PATCH'):'POST',body)
  }
  function photo(e,id) {
    e.preventDefault()
    send('/events/'+id+'/photo','PUT',new FormData(e.currentTarget))
  }
  const person = id => {
    if (heads.loading) return 'Đang tải…'
    const assigned = heads.data?.find(h=>h._id===id)
    return assigned ? [assigned.fullName, assigned.username].filter(Boolean).join(' · ') : id ? 'Không tìm thấy tài khoản đang hoạt động' : 'Chưa phân công'
  }
  return <><div className="page-head"><h1>{label}</h1>
    {!canWrite && <button disabled={list.loading || busy} onClick={()=>setVersion(v=>v+1)}>Làm mới</button>}
    {canWrite && <button className="primary" onClick={()=>{setError('');setEdit({})}}>＋ Thêm {label.toLowerCase()}</button>}</div>
    {(list.error || heads.error || (!edit && error)) && <p role="alert">{list.error || heads.error || error}</p>}
    {list.loading && <p>Đang tải…</p>}{list.data?.length===0 && <p className="empty">Chưa có {label.toLowerCase()}</p>}
    {list.data?.map(item=><section className="panel" key={item._id}><div className="page-head"><h2>{item.name}</h2>
    {canWrite && <button onClick={()=>{setError('');setEdit(item)}}>Phân công</button>}</div>
    <p>Phụ trách · {canWrite ? person(departments?item.head:item.assignee) : [user.fullName,user.username].filter(Boolean).join(' · ')}</p>
    {departments ? <p>Chuyên ngành · {options.majors.filter(m=>item.majors.includes(m._id)).map(m=>m.name).join(', ') || '—'}</p> : <>
    {item.photoUpdatedAt && <img style={{maxWidth:'100%',maxHeight:320}} alt={'Ảnh '+item.name} src={'/api/events/'+item._id+'/photo?v='+encodeURIComponent(item.photoUpdatedAt)}/>}
    <form onSubmit={e=>photo(e,item._id)}><label>Ảnh sự kiện (PNG hoặc JPEG, tối đa 5 MB)<input type="file" name="photo" accept="image/png,image/jpeg" required/></label><button disabled={busy}>Cập nhật ảnh</button></form></>}</section>)}
    {edit && <Modal title={edit._id?'Phân công':'Thêm '+label.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      {(!edit._id || departments) && <label>Tên {label.toLowerCase()}<input name="name" required defaultValue={edit.name}/></label>}
      <label>Trưởng bộ môn<select name={departments?'head':'assignee'} required={!departments} defaultValue={edit.head || edit.assignee || ''}>
      <option value="">{departments?'Chưa phân công':'Chọn người phụ trách'}</option>{heads.data?.map(h=><option key={h._id} value={h._id}>{[h.fullName,h.username].filter(Boolean).join(' · ')}</option>)}</select></label>
      {departments && <fieldset><legend>Chuyên ngành</legend>{options.majors.map(m=><label className="switch" key={m._id}>
      <input name="majors" type="checkbox" value={m._id} defaultChecked={edit.majors?.includes(m._id)}/>{m.name}</label>)}</fieldset>}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu</button></form></Modal>}</>
}
