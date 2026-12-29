import EventStorage from '../components/EventStorage'
import EventStats from '../components/EventStats'
import EventPlan from '../components/EventPlan'
import LecturerPicker from '../components/LecturerPicker'
import {period,periodId} from '../period'
const colors={Seminar:'#2563a8',Workshop:'#7c3ca6','Ngoại khóa':'#047857','Khác':'#a34b08'}
import { useEffect, useState } from 'react'
import { api, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import Modal from '../components/ui/Modal'

function scheduleLabel({startsAt,endsAt}){
  const format=value=>value.slice(11)+' '+value.slice(0,10).split('-').reverse().join('/')
  return format(startsAt)+' – '+format(endsAt)+' (GMT+7)'
}

export default function Assignments({ departments = false }) {
  const {user,options,canWrite,refresh,check} = useWorkspace()
  const [version,setVersion] = useState(0)
  const [filter,setFilter]=useState('')
  const [edit,setEdit] = useState(null)
  const [error,setError] = useState('')
  const [timed,setTimed]=useState(false)
  const [busy,setBusy] = useState(false)
  const base = departments ? '/departments' : '/events'
  const list = useLoad(base,version,{keepPrevious:true})
  useEffect(() => {
    if (departments || edit) return
    const reload = () => {
      if (!document.hidden) setVersion(v=>v+1)
    }
    const timer = window.setInterval(reload,30000)
    window.addEventListener('focus',reload)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus',reload)
    }
  },[departments,edit])
  const head = user.role==='department_head'
  const manage = canWrite || (head && !departments)
  const lecturers = useLoad(manage ? '/lecturers' : null,version)
  const available=useLoad(head&&edit?.team?'/lecturers?available=1':null,version)
  const [saved,setSaved]=useState(false)
  const [semester,setSemester]=useState('')
  const [department,setDepartment]=useState('')
  const events=list.data?.filter(e=>(!semester||periodId(e)===semester)&&(!department||e.department===department))||[]
  const [history,setHistory]=useState(false)
  const archived=useLoad(history&&manage&&!departments?'/events?deleted=1':null,version)
  const storage=useLoad(canWrite&&!departments?'/events/storage':null,version+':'+check,{keepPrevious:true})
  const cleanup=useLoad(!departments&&user.role==='super_admin'?'/events/cleanup':null,version)
  const heads = useLoad(canWrite ? '/department-heads' : null,version)
  const states={planned:'Chưa tổ chức',ongoing:'Đang tổ chức',completed:'Hoàn thành',cancelled:'Đã hủy'}
  const plans={draft:'Chưa gửi',pending:'Chờ duyệt',returned:'Trả lại',approved:'Đã duyệt'}
  const priority=item=>head?item.planState==='pending':user.role==='lecturer'&&item.lecturer===user._id&&['draft','returned'].includes(item.planState||'draft')
  const rows=events.filter(item=>(!saved||item.bookmarked)&&(!filter||(item.planState||'draft')===filter)).sort((a,b)=>Number(priority(b))-Number(priority(a)))
  const label = departments ? 'Bộ môn' : manage ? 'Sự kiện' : 'Sự kiện được giao'
  async function send(path,method,body) {
    setError(''); setBusy(true)
    try { await api(path,{method,body}); setEdit(null);refresh(); setVersion(v=>v+1) }
    catch(err){ setError(err.message) } finally { setBusy(false) }
  }
  function save(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if(edit.team)return send('/departments/me/lecturers','PUT',{lecturers:form.getAll('lecturers')})
    if(!departments){
      [body.schoolYear,body.term]=body.period.split('/')
      if(timed){
        body.startsAt=body.eventDate+'T'+body.startTime
        if(body.endsAt<=body.startsAt)return setError('Giờ kết thúc phải sau giờ bắt đầu')
        delete body.startTime
      }
    }
    if(edit._id && !departments && ((head && edit.lecturer!==body.lecturer)||(!head&&edit.assignee!==body.assignee)) &&
      (edit.planFile||edit.driveUrl) && !window.confirm('Đổi người phụ trách sẽ yêu cầu gửi duyệt lại. Lịch sử cũ được giữ. Tiếp tục?'))return
    if(departments) {body.majors = form.getAll('majors');body.lecturers=form.getAll('lecturers')}
    send(base+(edit._id?'/'+edit._id:''),edit._id?(departments?'PUT':'PATCH'):'POST',body)
  }
  const person = id => {
    if (heads.loading) return 'Đang tải…'
    const assigned = heads.data?.find(h=>h._id===id)
    return assigned ? [assigned.fullName, assigned.username].filter(Boolean).join(' · ') : id ? 'Không tìm thấy tài khoản đang hoạt động' : 'Chưa phân công'
  }
  return <><div className="page-head">{!departments&&<h1>{label}</h1>}
    {!canWrite && <button disabled={list.loading || busy} onClick={()=>setVersion(v=>v+1)}>Làm mới</button>}
    {head&&<button disabled={!lecturers.data} onClick={()=>setEdit({team:true})}>Giảng viên trong bộ môn</button>}
    {manage && <button className="primary" onClick={()=>{setError('');setTimed(true);setEdit({})}}>＋ Thêm {label.toLowerCase()}</button>}</div>
    {(list.error || heads.error || (!edit && error)) && <p role="alert">{list.error || heads.error || error}</p>}
    {storage.error&&<p role="alert">{storage.error}</p>}
    {storage.data&&<EventStorage {...storage.data}/>}
    {cleanup.error&&<p role="alert">{cleanup.error}</p>}
    {cleanup.data?.length>0&&<details className="panel">
      <summary>Dọn ZIP sau 18 tháng ({cleanup.data.length} sự kiện)</summary>
      {cleanup.data.map(item=><p key={item._id}>{item.name} · {item.eventDate} · {item.count} ZIP · {(item.bytes/1048576).toLocaleString('vi-VN',{maximumFractionDigits:2})} MB{' '}
        <button className="delete-event" disabled={busy} onClick={()=>{
          if(window.confirm('Xóa vĩnh viễn '+item.count+' tệp ZIP của “'+item.name+'”? Sự kiện, lịch sử và liên kết Drive được giữ lại.'))
            send('/events/'+item._id+'/cleanup','POST',{revision:item.revision})
        }}>Dọn ZIP</button></p>)}
    </details>}
    {!departments&&<div className="filters"><label>Học kỳ<select value={semester} onChange={e=>setSemester(e.target.value)}><option value="">Tất cả học kỳ</option>
      {options.periods.map(p=><option key={periodId(p)} value={periodId(p)}>{period(p.schoolYear,p.term)}</option>)}</select></label>
      {canWrite&&<label>Bộ môn<select value={department} onChange={e=>setDepartment(e.target.value)}>
        <option value="">Tất cả bộ môn</option>
        {options.departments?.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}
      </select></label>}
      <button aria-pressed={saved} onClick={()=>setSaved(!saved)}>{saved?'★ Chỉ mục đã lưu':'☆ Lọc đã lưu'}</button></div>}
    {(head||canWrite)&&!departments&&!list.loading&&!list.error&&<EventStats events={rows} states={states}/>}
    {!departments&&<div className="tabs"><button aria-pressed={!filter} onClick={()=>setFilter('')}>Tất cả</button>
      {Object.entries(plans).map(([key,name])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{name} ({events.filter(r=>(r.planState||'draft')===key).length||0})</button>)}</div>}
    {list.loading && <p>Đang tải…</p>}{rows?.length===0 && <p className="empty">Chưa có {label.toLowerCase()}</p>}
    {rows?.map(item=><section className="panel" key={item._id}><div className="page-head"><h2>{item.name}</h2>
    {!departments&&<><span style={{background:colors[item.category]||colors['Khác'],color:'white',borderRadius:16,padding:'4px 12px'}}>{item.category||'Khác'}</span>
    <b>{item.term&&period(item.schoolYear,item.term)} · {plans[item.planState||'draft']}</b>
    <button aria-pressed={!!item.bookmarked} disabled={busy} onClick={()=>send('/events/'+item._id+'/bookmark','PUT',{bookmarked:!item.bookmarked})}>{item.bookmarked?'★ Đã lưu':'☆ Lưu'}</button></>}
    {manage && <button onClick={()=>{setError('');setTimed(Boolean(item.startsAt));setEdit(item)}}>Sửa và phân công</button>}
    {manage&&!departments&&item.canDelete&&<details className="event-menu">
      <summary aria-label={'Thao tác khác · '+item.name}>⋮</summary>
      <button type="button" className="delete-event" disabled={busy} onClick={()=>{
        if(window.confirm('Xóa sự kiện “'+item.name+'” và xóa vĩnh viễn toàn bộ ZIP của sự kiện? Lịch sử vẫn được giữ.'))send(base+'/'+item._id,'DELETE')
      }}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg> Xóa sự kiện</button>
    </details>}</div>
    {user.role!=='lecturer'&&<p>Trưởng bộ môn · {canWrite?person(departments?item.head:item.assignee):user.fullName||user.username}</p>}
    {!departments&&<>
      <p>{[states[item.state||'planned'],item.location,item.startsAt?scheduleLabel(item):item.eventDate&&'Ngày tổ chức '+item.eventDate,item.deadline&&'Hạn nộp '+item.deadline].filter(Boolean).join(' · ')}</p>

    </>}
    {!departments && manage && <p>Giảng viên chính · {lecturers.data?.find(l=>l._id===item.lecturer)?.username || 'Chưa phân công'}</p>}
    {departments && <p>Giảng viên · {lecturers.data?.filter(l=>item.lecturers?.includes(l._id)).map(l=>l.fullName||l.username).join(', ')||'—'}</p>}
    {departments ? <p>Chuyên ngành · {options.majors.filter(m=>item.majors.includes(m._id)).map(m=>m.name).join(', ') || '—'}</p> :
      <EventPlan user={user} event={item} version={version} refresh={()=>setVersion(v=>v+1)}/>}</section>)}
    {!departments&&manage&&<details className="panel" onToggle={e=>setHistory(e.currentTarget.open)}>
      <summary>Lịch sử xóa sự kiện</summary>
      {archived.loading&&<p>Đang tải…</p>}
      {archived.error&&<p role="alert">{archived.error}</p>}
      {archived.data?.length===0&&<p>Chưa có sự kiện đã xóa</p>}
      {archived.data?.map(item=><article key={item._id}>
        <h3>{item.name} · {new Date(item.deletedAt).toLocaleString('vi-VN')}</h3>
        <EventPlan user={user} event={item}/>
      </article>)}
    </details>}
    {edit?.team&&<Modal title="Giảng viên trong bộ môn" close={()=>setEdit(null)}><form onSubmit={save}>
      <LecturerPicker items={available.data} initial={lecturers.data?.map(l=>l._id)}/>
      {(available.error||error)&&<p role="alert">{available.error||error}</p>}
      <button disabled={!available.data||busy}>Lưu</button></form></Modal>}
    {edit && !edit.team && <Modal title={edit._id?'Sửa và phân công':'Thêm '+label.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      <label>Tên {departments&&edit.code==='CB'?'bộ môn':label.toLowerCase()}<input name="name" required defaultValue={edit.name}/></label>
      {!departments&&<>
        <label>Học kỳ<select name="period" required defaultValue={periodId(edit.term?edit:options.current)}><option value="">Chọn học kỳ</option>{options.periods.map(p=><option key={periodId(p)} value={periodId(p)}>{period(p.schoolYear,p.term)}</option>)}</select></label>
        <label>Loại sự kiện<select name="category" defaultValue={edit.category||'Khác'}>{Object.keys(colors).map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Ngày bắt đầu<input type="date" name="eventDate" required={timed} defaultValue={edit.eventDate}/></label>
        {edit._id&&!edit.startsAt&&<label className="switch"><input type="checkbox" checked={timed} onChange={e=>setTimed(e.target.checked)}/>Đặt giờ tự động</label>}
        {timed&&<>
          <label>Giờ bắt đầu (GMT+7)<input type="time" required name="startTime" defaultValue={edit.startsAt?.slice(11)}/></label>
          <label>Kết thúc (GMT+7)<input type="datetime-local" required name="endsAt" defaultValue={edit.endsAt}/></label>
        </>}
        <label>Hạn gửi kế hoạch<input type="date" name="deadline" defaultValue={edit.deadline}/></label>
        <label>Địa điểm<input name="location" defaultValue={edit.location}/></label>
        {timed?<label key="auto">Trạng thái tổ chức<select name="state" defaultValue={edit.state==='cancelled'?'cancelled':'planned'}>
          <option value="planned">Tự động theo lịch</option><option value="cancelled">Đã hủy</option>
        </select></label>:<label key="manual">Trạng thái tổ chức<select name="state" defaultValue={edit.state||'planned'}>{Object.entries(states).map(([k,n])=>
          <option key={k} value={k} disabled={['ongoing','completed'].includes(k)&&edit.planState!=='approved'}>{n}</option>)}</select></label>}
      </>}
      {head ? <LecturerPicker items={lecturers.data} single initial={[edit.lecturer]}/> : <label>Trưởng bộ môn<select name={departments?'head':'assignee'} required={!departments} defaultValue={edit.head || edit.assignee || ''}>
      <option value="">{departments?'Chưa phân công':'Chọn người phụ trách'}</option>{heads.data?.map(h=><option key={h._id} value={h._id}>{[h.fullName,h.username].filter(Boolean).join(' · ')}</option>)}</select></label>}
      {departments&&<LecturerPicker items={lecturers.data} initial={edit.lecturers}/>}
      {departments && <fieldset><legend>Chuyên ngành</legend>{options.majors.map(m=><label className="switch" key={m._id}>
      <input name="majors" type="checkbox" value={m._id} defaultChecked={edit.majors?.includes(m._id)}/>{m.name}</label>)}</fieldset>}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || (departments && !lecturers.data)}>Lưu</button></form></Modal>}</>
}
