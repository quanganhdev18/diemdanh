import EventGallery from '../components/EventGallery'
import { useEffect, useState } from 'react'
import { api, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import Modal from '../components/ui/Modal'

export default function Assignments({ departments = false }) {
  const {user,options,canWrite,refresh} = useWorkspace()
  const [version,setVersion] = useState(0)
  const [filter,setFilter]=useState('')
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
  const states={planned:'Chưa tổ chức',ongoing:'Đang tổ chức',completed:'Hoàn thành',cancelled:'Đã hủy'}
  const plans={draft:'Chưa gửi',pending:'Chờ duyệt',returned:'Trả lại',approved:'Đã duyệt'}
  const priority=item=>head?item.planState==='pending':user.role==='lecturer'&&item.lecturer===user._id&&['draft','returned'].includes(item.planState||'draft')
  const rows=list.data?.filter(item=>!filter||(item.planState||'draft')===filter).sort((a,b)=>Number(priority(b))-Number(priority(a)))
  const label = departments ? 'Ngành' : manage ? 'Sự kiện' : 'Sự kiện được giao'
  async function send(path,method,body) {
    setError(''); setBusy(true)
    try { await api(path,{method,body}); setEdit(null);refresh(); setVersion(v=>v+1) }
    catch(err){ setError(err.message) } finally { setBusy(false) }
  }
  function save(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if(head)body.assistants=form.getAll('assistants')
    if(edit._id && !departments && ((head && edit.lecturer!==body.lecturer)||(!head&&edit.assignee!==body.assignee)) &&
      edit.planFile && !window.confirm('Đổi người phụ trách sẽ yêu cầu gửi duyệt lại. Lịch sử cũ được giữ. Tiếp tục?'))return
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
    {!departments&&<div className="tabs"><button aria-pressed={!filter} onClick={()=>setFilter('')}>Tất cả</button>
      {Object.entries(plans).map(([key,name])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{name} ({list.data?.filter(r=>(r.planState||'draft')===key).length||0})</button>)}</div>}
    {list.loading && <p>Đang tải…</p>}{rows?.length===0 && <p className="empty">Chưa có {label.toLowerCase()}</p>}
    {rows?.map(item=><section className="panel" key={item._id}><div className="page-head"><h2>{departments?item.name.replace(/^Bộ môn\s+/i,''):item.name}</h2>
    {manage && <button onClick={()=>{setError('');setEdit(item)}}>Sửa và phân công</button>}</div>
    {user.role!=='lecturer'&&<p>Trưởng bộ môn · {canWrite?person(departments?item.head:item.assignee):user.fullName||user.username}</p>}
    {!departments&&<>
      <p>{[states[item.state||'planned'],item.location,item.eventDate&&'Ngày tổ chức '+item.eventDate,item.deadline&&'Hạn nộp '+item.deadline].filter(Boolean).join(' · ')}</p>
      {user.role==='lecturer'&&<p>{item.lecturer===user._id?'Giảng viên chính':'Giảng viên phối hợp'}</p>}
      {manage&&<button disabled={busy} onClick={()=>window.confirm('Xóa sự kiện chưa có hồ sơ?')&&send(base+'/'+item._id,'DELETE')}>Xóa sự kiện</button>}
      {manage&&item.assistants?.length>0&&<p>Phối hợp · {lecturers.data?.filter(l=>item.assistants.includes(l._id)).map(l=>l.username).join(', ')}</p>}
    </>}
    {!departments && manage && <p>Giảng viên chính · {lecturers.data?.find(l=>l._id===item.lecturer)?.username || 'Chưa phân công'}</p>}
    {departments && <p>Giảng viên · {lecturers.data?.filter(l=>item.lecturers?.includes(l._id)).map(l=>l.fullName||l.username).join(', ')||'—'}</p>}
    {departments ? <p>Chuyên ngành · {options.majors.filter(m=>item.majors.includes(m._id)).map(m=>m.name).join(', ') || '—'}</p> :
      <EventGallery user={user} event={item} version={version} refresh={()=>setVersion(v=>v+1)}/>}</section>)}
    {edit && <Modal title={edit._id?'Sửa và phân công':'Thêm '+label.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      <label>Tên {label.toLowerCase()}<input name="name" required defaultValue={departments?edit.name?.replace(/^Bộ môn\s+/i,''):edit.name}/></label>
      {!departments&&<>
        <label>Ngày tổ chức<input type="date" name="eventDate" defaultValue={edit.eventDate}/></label>
        <label>Hạn gửi kế hoạch<input type="date" name="deadline" defaultValue={edit.deadline}/></label>
        <label>Địa điểm<input name="location" defaultValue={edit.location}/></label>
        <label>Trạng thái tổ chức<select name="state" defaultValue={edit.state||'planned'}>{Object.entries(states).map(([k,n])=>
          <option key={k} value={k} disabled={['ongoing','completed'].includes(k)&&edit.planState!=='approved'}>{n}</option>)}</select></label>
      </>}
      {head ? <label>Giảng viên chính<select name="lecturer" required defaultValue={edit.lecturer||''}>
        <option value="">Chọn giảng viên</option>{lecturers.data?.map(l=><option key={l._id} value={l._id}>{l.fullName||l.username}</option>)}
      </select>{lecturers.error}</label> : <label>Trưởng bộ môn<select name={departments?'head':'assignee'} required={!departments} defaultValue={edit.head || edit.assignee || ''}>
      <option value="">{departments?'Chưa phân công':'Chọn người phụ trách'}</option>{heads.data?.map(h=><option key={h._id} value={h._id}>{[h.fullName,h.username].filter(Boolean).join(' · ')}</option>)}</select></label>}
      {head&&<fieldset><legend>Giảng viên phối hợp</legend>{lecturers.data?.map(l=><label key={l._id} className="switch">
        <input type="checkbox" value={l._id} name="assistants" defaultChecked={edit.assistants?.includes(l._id)}/>{l.fullName||l.username}</label>)}</fieldset>}
      {departments && <fieldset><legend>Giảng viên</legend>{lecturers.data?.map(l=><label className="switch" key={l._id}>
        <input type="checkbox" name="lecturers" value={l._id} defaultChecked={edit.lecturers?.includes(l._id)}/>{l.fullName||l.username}</label>)}{lecturers.error||(!lecturers.data?.length && 'Chưa có tài khoản giảng viên')}</fieldset>}
      {departments && <fieldset><legend>Chuyên ngành</legend>{options.majors.map(m=><label className="switch" key={m._id}>
      <input name="majors" type="checkbox" value={m._id} defaultChecked={edit.majors?.includes(m._id)}/>{m.name}</label>)}</fieldset>}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || (departments && !lecturers.data)}>Lưu</button></form></Modal>}</>
}
