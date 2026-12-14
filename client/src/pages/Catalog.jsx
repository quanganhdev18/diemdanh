import { StandingLabel } from '../components/Standing'
import { period,rangeYear } from '../period'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../context/AuthContext'
import { api, query, useLoad } from '../api/http'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'

const catalogs = {
  majors:['Chuyên ngành',[['name','Tên chuyên ngành'],['classPrefixes','Tiền tố lớp']]],
  subjects:['Môn',[['code','Mã môn'],['name','Tên môn'],['major','Chuyên ngành','majors'],['totalSessions','Số buổi',[9,18]],['block','Block',[1,2]]]],
  classes:['Lớp môn',[['name','Tên lớp môn'],['subject','Môn','subjects'],['schoolYear','Năm học'],['term','Học kỳ',['Spring','Summer','Fall']],['block','Block',[1,2]],['teacher','Giảng viên','teachers'],['room','Phòng','rooms'],['startDate','Ngày bắt đầu','date'],['endDate','Ngày kết thúc','date'],['shift','Ca','number']]],
  groups:['Lớp sinh viên',[['code','Mã lớp'],['major','Chuyên ngành','majors'],['cohort','Khóa']]],
  students:['Sinh viên',[['code','Mã SV'],['fullName','Họ tên'],['group','Lớp sinh viên','groups'],['loginCode','Mã đăng nhập']]],
  teachers:['Giảng viên',[['username','Tài khoản'],['fullName','Họ tên']]],
  rooms:['Phòng học',[['code','Mã phòng'],['area','Khu vực'],['description','Mô tả']]]
}
const nameOf = item => item?.code || item?.fullName || item?.username || item?.name
export default function Catalog() {
  const {canWrite,user,options,schoolYear,term} = useWorkspace()
  const [resource, setResource] = useState('majors')
  if(!canWrite) return <><h1>Sinh viên</h1>
    {user.role==='lecturer' && <section className="panel"><h2>Lớp đang phụ trách</h2>
      <div className="actions">{options.classes.filter(c=>c.schoolYear===schoolYear && c.term===term).map(c=>
        <Link key={c._id} className="button" to={'/classes/'+c._id}>{c.name}{c.block?' · Block '+c.block:''}</Link>)}</div>
    </section>}
    <CatalogList resource="students"/></>
  return <><h1>Quản lý đào tạo</h1><div className="tabs">{Object.entries(catalogs).map(([key,[name]])=>
    <button key={key} aria-pressed={key===resource} onClick={()=>setResource(key)}>{name}</button>)}</div>
    <CatalogList key={resource} resource={resource}/></>
}
function CatalogList({resource}) {
  const {options,canWrite,schoolYear,term,version,refresh} = useWorkspace()
  const [major,setMajor]=useState('')
  const [block,setBlock]=useState('')
  const [search,setSearch] = useState('')
  const [page,setPage] = useState(1)
  const [edit,setEdit] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [name,fields] = catalogs[resource]
  const base = '/catalog/'+resource
  const data = useLoad(base+'?'+query({q:search,page,major,block,...(resource==='classes'?{schoolYear,term}:{})}),version)
  const rows = data.data?.items || []
  function column(row,key,type) {
    const value = row[key]
    if(key==='term') return period(row.schoolYear,row.term)
    if ((resource==='students' || resource==='classes') && key===fields[0][0]) return <Link to={'/'+resource+'/'+row._id}>{value}</Link>
    if (options[type]) return nameOf(options[type].find(x=>x._id===value)) ?? '—'
    if (type==='date') return value?.slice(0,10)
    return Array.isArray(value) ? value.join(', ') : value
  }
  async function save(e) {
    e.preventDefault()
    const input = Object.fromEntries(new FormData(e.currentTarget))
    if(resource==='classes') input.schoolYear=rangeYear(input.schoolYear,input.term)
    for (const [key,,type] of fields) {
      if (input[key] === '') { if (edit._id) input[key]=null; else delete input[key] }
      if (key==='classPrefixes') input[key]=(input[key] || '').split(',').map(s=>s.trim()).filter(Boolean)
      if (type==='number' && input[key]!=null) input[key]=Number(input[key])
    }
    setBusy(true)
    try { await api(base+(edit._id?'/'+edit._id:''),{method:edit._id?'PATCH':'POST',body:input});setEdit(null);refresh() }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  async function remove(row) {
    if (!window.confirm('Xóa '+name+' này?')) return
    try { await api(base+'/'+row._id,{method:'DELETE'});setPage(1);refresh() } catch(err){setError(err.message)}
  }
  const alerts=useLoad(resource==='students' && canWrite && schoolYear ? '/records?'+query({schoolYear,term}):null,version)
  const columns = fields.filter(([key])=>key!=='schoolYear').slice(0,5).map(([key,label,type])=>[label,row=>column(row,key,type)])
  if (resource==='students') columns.push(['Trạng thái',row=><StandingLabel student={row}/>])
  if (canWrite && resource==='students') columns.push(['Cảnh báo môn',row=>alerts.data?.filter(r=>r.studentId===row._id && r.subjectWarning).map(r=><div key={r.classId} className="dropout-tag">{r.subjectCode} · {r.status}</div>)])
  if (canWrite) columns.push(['Thao tác',row=><div className="actions"><button onClick={()=>{setError('');setEdit(row)}}>Sửa</button><button onClick={()=>remove(row)}>Xóa</button></div>])
  return <section className="panel"><div className="page-head"><h2>{name}</h2>{canWrite && <button className="primary" onClick={()=>{setError('');setEdit({})}}>＋ Thêm</button>}</div>
    {alerts.error && <p role="alert">{alerts.error}</p>}
    <div className="filters">
    {['groups','subjects'].includes(resource) && <label>Chuyên ngành<select value={major} onChange={e=>{setMajor(e.target.value);setPage(1)}}><option value="">Tất cả</option>{options.majors.map(m=><option key={m._id} value={m._id}>{m.name}</option>)}</select></label>}
    {['subjects','classes'].includes(resource) && <label>Block<select value={block} onChange={e=>{setBlock(e.target.value);setPage(1)}}><option value="">Tất cả</option><option value="1">Block 1</option><option value="2">Block 2</option></select></label>}
    <label>Tìm kiếm<input aria-label="Tìm kiếm" type="search" placeholder={'Tìm '+name.toLowerCase()} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label></div>
    {(data.error || (!edit && error)) && <p role="alert">{data.error || error}</p>}
    {data.loading ? <p>Đang tải…</p> : <DataTable rows={rows} columns={columns}/>}
    <div className="pager"><button disabled={page<=1} onClick={()=>setPage(page-1)}>Trước</button>{page} / {Math.max(1,Math.ceil((data.data?.total??0)/20))}
    <button disabled={page*20 >= (data.data?.total??0)} onClick={()=>setPage(page+1)}>Sau</button></div>
    {edit && <Modal title={(edit._id?'Sửa ':'Thêm ')+name.toLowerCase()} close={()=>setEdit(null)}><form onSubmit={save}>
      {fields.map(([key,label,type],i)=>{
        const choices = Array.isArray(type)?type.map(x=>[x,x]):options[type]?.map(x=>[x._id,nameOf(x)])
        const value = edit[key] ?? ({schoolYear,term,totalSessions:18}[key] ?? '')
        if(key==='schoolYear') return <label key={key}>Năm của kỳ<input type="number" min="1900" max="9999" required name={key} defaultValue={period(value,edit.term||term).split(' ')[1]||new Date().getFullYear()}/></label>
        const required = i===0 || (resource==='classes' && ['subject','schoolYear','term'].includes(key)) || (resource==='students' && key==='fullName')
        return <label key={key}>{label}{choices ? <select name={key} required={required} defaultValue={value}><option value="">Chọn</option>{choices.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select> :
        <input required={required} type={type || 'text'} name={key} defaultValue={type==='date'?String(value).slice(0,10):value}/>}</label>
      })}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu</button></form></Modal>}</section>
}
