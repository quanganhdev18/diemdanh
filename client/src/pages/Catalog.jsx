import { AdmissionFields, StandingLabel } from '../components/Standing'
import PeriodOptions from '../components/PeriodOptions'
import { period,periodId,activeBlock,hasDates } from '../period'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../context/AuthContext'
import { api, query, useLoad } from '../api/http'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'

const catalogs = {
  majors:['Chuyên ngành',[['name','Tên chuyên ngành'],['classPrefixes','Tiền tố lớp']]],
  subjects:['Môn',[['code','Mã môn'],['name','Tên môn'],['department','Ngành phụ trách','departments'],['majors','Chuyên ngành'],['totalSessions','Số buổi','number'],['maxAbsences','Vắng tối đa','number'],['makeupLimit','Bù tối đa','number'],['block','Block gợi ý',[1,2]]]],
  classes:['Lớp môn',[['name','Tên lớp môn'],['subject','Môn','subjects'],['schoolYear','Năm học'],['term','Học kỳ'],['block','Block',[1,2]],['teacher','Giảng viên','teachers'],['room','Phòng','rooms'],['startDate','Ngày bắt đầu','date'],['endDate','Ngày kết thúc','date'],['shift','Ca','number']]],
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
  const {user,options,canWrite,schoolYear,term,version,refresh} = useWorkspace()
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
  const data = useLoad(base+'?'+query({q:search,page,major,block,...(resource==='classes'||user.role==='lecturer'?{schoolYear,term}:{})}),version)
  const rows = data.data?.items || []
  function column(row,key,type) {
    const value = row[key]
    if(key==='department' && value)return options.departments.find(d=>d._id===value)?.name||'—'
    if(key==='department' && !value)return options.departments.find(d=>d.majors?.includes(row.major))?.name||'Chưa phân công'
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
    if(resource==='subjects'){input.majors=form.getAll('majors');input.shared=form.has('shared')}
    if(resource==='classes'){
      const [year,semester]=input.term.split('/')
      input.schoolYear=year
      input.term=semester
    }
    for (const [key,,type] of fields) {
      if (input[key] === '') { if (edit._id) input[key]=null; else delete input[key] }
      if (key==='classPrefixes') input[key]=(input[key] || '').split(',').map(s=>s.trim()).filter(Boolean)
      if (type==='number' && input[key]!=null) input[key]=Number(input[key])
    }
    if(resource==='subjects' && edit._id && ['totalSessions','maxAbsences','makeupLimit'].some(k=>edit[k]!==input[k])){
      if(!window.confirm('Áp dụng quy định mới cho các lớp đang học? Lớp đã hoàn thành giữ nguyên quy định cũ.'))return
      input.confirmPolicy=true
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
  const columns = fields.filter(([key])=>key!=='schoolYear'&&(canWrite||key!=='loginCode')).slice(0,resource==='subjects'?8:5).map(([key,label,type])=>[label,row=>column(row,key,type)])
  if (resource==='students') columns.push(['Trạng thái',row=><StandingLabel student={row}/>])
  if (canWrite && resource==='students') columns.push(['Cảnh báo môn',row=>alerts.data?.filter(r=>r.studentId===row._id && r.subjectWarning).map(r=><div key={r.classId} className="dropout-tag">{r.dropout?'Cảnh báo bỏ học · ':''}{r.subjectCode} · {r.status}</div>)])
  if (canWrite) columns.push(['Thao tác',row=><div className="actions"><button onClick={()=>{setError('');setEdit(row)}}>Sửa</button><button onClick={()=>remove(row)}>Xóa</button>
    {resource==='teachers'&&user.role==='super_admin'&&!row.user&&<Link to={'/accounts?teacher='+row._id}>Tạo tài khoản</Link>}</div>])
  return <section className="panel"><div className="page-head"><h2>{name}</h2>{canWrite && <button className="primary" onClick={()=>{setError('');setEdit({})}}>＋ Thêm</button>}</div>
    {resource==='students'&&user.role==='lecturer'&&<p>{period(schoolYear,term)} · Sinh viên các lớp được phân công</p>}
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
        if(resource==='students' && key==='code' && edit._id)return <p key={key}>Mã sinh viên · {edit.code}</p>
        if(key==='group'&&edit._id)return <p key={key}>Để chuyển lớp, mở hồ sơ bằng mã sinh viên.</p>
        if(key==='majors')return <fieldset key={key}><legend>Chuyên ngành được học</legend>
          {options.majors.map(m=><label className="switch" key={m._id}><input type="checkbox" name="majors" value={m._id}
            defaultChecked={(edit.majors?.length?edit.majors:[edit.major]).includes(m._id)}/>{m.name}</label>)}
        </fieldset>
        if(key==='department')return <fieldset key={key}><legend>Đơn vị phụ trách</legend>
          <label className="switch"><input type="checkbox" name="shared" checked={!!edit.shared} onChange={e=>setEdit({...edit,shared:e.target.checked})}/>Môn dùng chung · Bộ môn Cơ bản</label>
          {!edit.shared&&<select aria-label="Ngành phụ trách" name="department" required defaultValue={edit.department||options.departments.find(d=>d.majors?.includes(edit.major))?._id||''}>
            <option value="">Chọn ngành</option>{options.departments.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select>}
        </fieldset>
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
        const required = i===0 || (resource==='classes' && ['subject','schoolYear','term','block'].includes(key)) || (resource==='students' && key==='fullName')
        return <label key={key}>{label}{choices ? <select key={key==='block'?periodId(edit):key} name={key} required={required} defaultValue={value}><option value="">Chọn</option>{choices.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select> :
        <input required={required} type={type || 'text'} name={key} defaultValue={type==='date'?String(value).slice(0,10):value}/>}</label>
      })}
      {resource==='students' && !edit._id && <AdmissionFields/>}
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu</button></form></Modal>}</section>
}
