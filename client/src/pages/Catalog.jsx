import Assignments from './Assignments'
import PeriodOptions from '../components/PeriodOptions'
import { period,matchesPeriod,periodId,activeBlock,hasDates } from '../period'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../context/AuthContext'
import { api, query, useLoad } from '../api/http'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'

const catalogs = {
  majors:['Chuyên ngành',[['name','Tên chuyên ngành'],['classPrefixes','Tiền tố lớp']]],
  subjects:['Mã môn',[['code','Mã môn'],['name','Tên môn'],['majors','Chuyên ngành'],['totalSessions','Số buổi','number'],['maxAbsences','Vắng tối đa','number']]],
  classes:['Mã lớp',[['name','Mã lớp'],['subject','Mã môn','subjects'],['schoolYear','Năm học'],['term','Học kỳ'],['block','Block',[1,2]],['teacher','Giảng viên','teachers'],['interCampus','Liên cơ sở'],['partnerCampus','Cơ sở phối hợp'],['startDate','Ngày bắt đầu','date'],['endDate','Ngày kết thúc','date'],['shift','Ca','number']]],
  teachers:['Giảng viên',[['email','Email','email'],['fullName','Họ tên']]],
  students:['Sinh viên',[['code','Mã SV'],['fullName','Họ tên'],['major','Chuyên ngành','majors'],['cohort','Khóa'],['loginCode','Mã đăng nhập']]],
}
const nameOf = item => item?.username?[item.fullName,item.email||item.username].filter(Boolean).join(' · '):item?.code||item?.name
export default function Catalog() {
  const {canWrite,user,options,schoolYear,term} = useWorkspace()
  const [resource, setResource] = useState('departments')
  if(!canWrite) return <><h1>Sinh viên</h1>
    {user.role==='lecturer' && <section className="panel"><h2>Lớp đang phụ trách</h2>
      <div className="actions">{options.classes.filter(c=>matchesPeriod(c,schoolYear,term)).map(c=>
        <Link key={c._id} className="button" to={'/classes/'+c._id}>{c.name}{schoolYear==='all'&&' · '+period(c.schoolYear,c.term)}{c.block?' · Block '+c.block:''}</Link>)}</div>
    </section>}
    <CatalogList key={schoolYear+term} resource="students"/></>
  return <><h1>Quản lý đào tạo</h1><div className="tabs">{Object.entries({departments:['Bộ môn'],...catalogs}).map(([key,[name]])=>
    <button key={key} aria-pressed={key===resource} onClick={()=>setResource(key)}>{name}</button>)}</div>
    {resource==='departments'?<Assignments departments/>:<CatalogList key={resource==='classes'?resource+schoolYear+term:resource} resource={resource}/>}</>
}
function CatalogList({resource}) {
  const {user,options,canWrite,schoolYear,term,version,refresh} = useWorkspace()
  const [credentials,setCredentials]=useState([])
  function download(){
    const rows=[['Email','Tài khoản','Mật khẩu tạm'],...credentials.map(c=>[c.email,c.username,c.password])]
    const csv=rows.map(row=>row.map(v=>'"'+(/^[=+@-]/.test(v)?"'":"")+v+'"').join(',')).join('\r\n')
    const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url
    link.download='tai-khoan-ban-dau.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const [studentStatus,setStudentStatus]=useState('')
  const statusOptions=Object.entries(options.studentStatuses||{}).map(([code,label])=>
    <option key={code} value={code}>{code} · {label}</option>)
  const [cohort,setCohort]=useState('')
  const [major,setMajor]=useState('')
  const [manualBlock,setBlock]=useState(null)
  const schedule=options.periods?.find(p=>p.schoolYear===schoolYear&&p.term===term)
  const block=manualBlock??(resource==='classes'?activeBlock(schedule):'')
  const [search,setSearch] = useState('')
  const [page,setPage] = useState(1)
  const [edit,setEdit] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [name,fields] = catalogs[resource]
  const base = '/catalog/'+resource
  const data = useLoad(base+'?'+query({q:search,page,major,cohort,studentStatus,block,...(resource==='classes'&&schoolYear!=='all'||user.role==='lecturer'?{schoolYear,term}:{})}),version)
  const rows = data.data?.items || []
  function column(row,key,type) {
    const value = row[key]
    if(key==='majors')return options.majors.filter(m=>(row.majors?.length?row.majors:[row.major]).includes(m._id)).map(m=>m.name).join(', ')||'—'
    if(key==='term') return period(row.schoolYear,row.term)
    if ((resource==='students' || resource==='classes') && key===fields[0][0]) return <Link to={'/'+resource+'/'+row._id}>{value}</Link>
    if (options[type]) return nameOf(options[type].find(x=>x._id===value)) ?? '—'
    if (type==='date') return value?.slice(0,10)
    return Array.isArray(value) ? value.join(', ') : value
  }
  async function save(e) {
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const input=Object.fromEntries(form)
    if(!input.studentStatus || input.studentStatus===edit.studentStatus)delete input.studentStatus
    if(resource==='subjects'){input.majors=form.getAll('majors');input.shared=form.has('shared')}
    if(resource==='classes'){
      input.interCampus=form.has('interCampus')
      if(!input.interCampus)input.partnerCampus=''
      const [year,semester]=input.term.split('/')
      input.schoolYear=year
      input.term=semester
    }
    for (const [key,,type] of fields) {
      if (input[key] === '') { if (edit._id) input[key]=null; else delete input[key] }
      if (key==='classPrefixes') input[key]=(input[key] || '').split(',').map(s=>s.trim()).filter(Boolean)
      if (type==='number' && input[key]!=null) input[key]=Number(input[key])
    }
    if(resource==='subjects' && edit._id && ['totalSessions','maxAbsences'].some(k=>edit[k]!==input[k])){
      if(!window.confirm('Áp dụng quy định mới cho các lớp đang học? Lớp đã hoàn thành giữ nguyên quy định cũ.'))return
      input.confirmPolicy=true
    }
    setBusy(true)
    try { const result=await api(base+(edit._id?'/'+edit._id:''),{method:edit._id?'PATCH':'POST',body:input});if(result?.credentials)setCredentials(old=>[result.credentials,...old]);setEdit(null);refresh() }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  async function remove(row) {
    if (!window.confirm('Xóa '+name+' này?')) return
    try { await api(base+'/'+row._id,{method:'DELETE'});setPage(1);refresh() } catch(err){setError(err.message)}
  }
  const showAlerts=resource==='students'&&canWrite
  const alerts=useLoad(showAlerts && schoolYear ? '/records?'+query({schoolYear,term}):null,version)
  const columns = fields.filter(([key])=>key!=='schoolYear'&&(canWrite||key!=='loginCode')).slice(0,resource==='subjects'?8:5).map(([key,label,type])=>[label,row=>column(row,key,type)])
  if(resource==='students') columns.push(['Trạng thái sinh viên',row=>options.studentStatuses?.[row.studentStatus]
    ? <span className="badge">{row.studentStatus} · {options.studentStatuses[row.studentStatus]}</span> : 'Chưa cập nhật'])
  if (showAlerts) columns.push(['Cảnh báo điểm danh',row=>alerts.data?.filter(r=>r.studentId===row._id && r.subjectWarning).map(r=><div key={r.classId} className="dropout-tag">{schoolYear==='all'&&r.period+' · '}{r.className} · {r.status}</div>)])
  if(resource==='teachers')columns.push(['Trạng thái',r=>r.activity==='inactive'?'Không hoạt động':r.activity==='event'?'Hoạt động · Sự kiện':'Hoạt động'])
  if(resource==='classes')columns.push(['Liên cơ sở',r=>r.interCampus?r.partnerCampus:'Không'])
  const canCreate = canWrite && (resource!=='teachers' || user.role==='super_admin')
  if (canWrite) columns.push(['Thao tác',row=><div className="actions">{(canCreate || row.user) && <button onClick={()=>{setError('');setEdit(row)}}>Sửa</button>}<button onClick={()=>remove(row)}>Xóa</button>
</div>])
  return <section className={resource==='students' && canWrite ? 'panel student-management' : 'panel'}><div className="page-head"><h2>{name}</h2>{canCreate && <button className="primary" onClick={()=>{setError('');setEdit({})}}>＋ Thêm</button>}</div>
    {resource==='students'&&user.role==='lecturer'&&<p>{period(schoolYear,term)} · Sinh viên các lớp được phân công</p>}
    {credentials.length>0&&<section className="panel" role="status"><h3>Lưu mật khẩu tạm trước khi rời trang</h3>
      <p>Danh sách chỉ có trong lần mở này. Giảng viên phải đổi mật khẩu khi đăng nhập lần đầu.</p>
      <DataTable rows={credentials} columns={[[ 'Email / tài khoản','email'],['Mật khẩu tạm','password']]}/>
      <button onClick={download}>Xuất tài khoản ban đầu (.csv)</button>
      <button onClick={()=>setCredentials([])}>Đã lưu, xóa khỏi màn hình</button></section>}
    {alerts.error && <p role="alert">{alerts.error}</p>}
    <div className="filters">
    {['students','subjects'].includes(resource) && <label>Chuyên ngành<select value={major} onChange={e=>{setMajor(e.target.value);setPage(1)}}><option value="">Tất cả</option>{options.majors.map(m=><option key={m._id} value={m._id}>{m.name}</option>)}</select></label>}
    {resource==='classes' && <label>Block<select value={block} onChange={e=>{setBlock(e.target.value);setPage(1)}}><option value="">Tất cả</option><option value="1">Block 1</option><option value="2">Block 2</option></select></label>}
    {resource==='students'&&<label>Khóa<input placeholder="K20" value={cohort} onChange={e=>{setCohort(e.target.value.toUpperCase());setPage(1)}}/></label>}
    {resource==='students'&&<label>Trạng thái sinh viên<select value={studentStatus} onChange={e=>{setStudentStatus(e.target.value);setPage(1)}}>
      <option value="">Tất cả</option>{statusOptions}</select></label>}
    <label>Tìm kiếm<input aria-label="Tìm kiếm" type="search" placeholder={'Tìm '+name.toLowerCase()} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label></div>
    {(data.error || (!edit && error)) && <p role="alert">{data.error || error}</p>}
    {data.loading ? <p>Đang tải…</p> : <DataTable rows={rows} columns={columns}/>}
    <div className="pager"><button disabled={page<=1} onClick={()=>setPage(page-1)}>Trước</button>{page} / {Math.max(1,Math.ceil((data.data?.total??0)/20))}
    <button disabled={page*20 >= (data.data?.total??0)} onClick={()=>setPage(page+1)}>Sau</button></div>
    {edit && <Modal title={(edit._id?'Sửa ':'Thêm ')+name.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      {resource==='students'&&canWrite&&<label>Trạng thái sinh viên
        <select name="studentStatus" defaultValue={edit.studentStatus||''}>
          <option value="" disabled>Chưa cập nhật</option>{statusOptions}
        </select></label>}
      {fields.map(([key,label,type],i)=>{
        if(resource==='students' && key==='code' && edit._id)return <p key={key}>Mã sinh viên · {edit.code}</p>
        if(key==='major'&&edit.major)return <p key={key}>Để chuyển chuyên ngành, mở hồ sơ bằng mã sinh viên.</p>
        if(key==='majors')return <fieldset key={key}><legend>Chuyên ngành được học</legend>
          {options.majors.map(m=><label className="switch" key={m._id}><input type="checkbox" name="majors" value={m._id}
            defaultChecked={(edit.majors?.length?edit.majors:[edit.major]).includes(m._id)}/>{m.name}</label>)}
          <label className="switch"><input type="checkbox" name="shared" defaultChecked={edit.shared}/>Môn dùng chung · Bộ môn Cơ bản</label>
        </fieldset>
        if(key==='interCampus')return <label key={key} className="switch"><input name={key} type="checkbox" checked={!!edit.interCampus} onChange={e=>setEdit({...edit,interCampus:e.target.checked})}/>Lớp liên cơ sở</label>
        if(key==='partnerCampus'&&!edit.interCampus)return null
        if(key==='email'&&edit.user)return <p key={key}>{edit.email||edit.username}<input type="hidden" name="email" value={edit.email||''}/></p>
        const choices = Array.isArray(type)?type.map(x=>[x,x]):options[type]?.map(x=>[x._id,nameOf(x)])
        const value = edit[key] ?? ({schoolYear,term,block}[key] ?? '')
        if(resource==='subjects' && type==='number')return <label key={key}>{label}<input type="number" name={key} min={key==='totalSessions'?1:0} step="1" required defaultValue={value}/></label>
        if(key==='schoolYear')return null
        if(key==='term'){
          const selected=edit.term!==undefined?periodId(edit):(hasDates(schedule)?periodId(schedule):'')
          return <label key={key}>Học kỳ<select name="term" required value={selected} onChange={e=>{
            const [schoolYear,term='']=e.target.value.split('/')
            const choice=options.periods.find(p=>periodId(p)===e.target.value)
            setEdit({...edit,schoolYear,term,block:activeBlock(choice)})
          }}>
            <PeriodOptions periods={options.periods} existing={edit._id?periodId(rows.find(r=>r._id===edit._id)):''} scheduledOnly empty="Chọn học kỳ"/>
          </select></label>
        }
        const required = i===0 || ['cohort','major','fullName','partnerCampus'].includes(key) || (resource==='classes' && ['subject','schoolYear','term','block'].includes(key)) || (resource==='students' && key==='fullName')
        return <label key={key}>{label}{choices ? <select key={key==='block'?periodId(edit):key} name={key} required={required} defaultValue={value}><option value="">Chọn</option>{choices.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select> :
        <input placeholder={key==='cohort'?'K20':key==='name'&&resource==='classes'?'COM1031.01':undefined} required={required} type={type || 'text'} name={key} defaultValue={type==='date'?String(value).slice(0,10):value}/>}</label>
      })}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu</button></form></Modal>}</section>
}
