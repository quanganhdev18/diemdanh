import {activeBlock,matchesPeriod,period} from '../period'
import { useSearchParams } from 'react-router-dom'
import { recordColumns } from '../components/ui/recordColumns'
import { query, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import DataTable from '../components/ui/DataTable'

const types = {risk:'Sinh viên có nguy cơ', failed:'Đã trượt điểm danh'}
export default function Reports({ warnings = false }) {
  const {canWrite,options,schoolYear,term,version,check} = useWorkspace()
  const [search, setSearch] = useSearchParams()
  const selected = search.get('type')
  const order=['departmentId','majorId','block','subjectId','classId']
  const filters = Object.fromEntries(order.map(key=>[key,search.get(key) || '']))
  const schedule=options.periods?.find(p=>p.schoolYear===schoolYear && p.term===term)
  const automaticBlock=activeBlock(schedule)
  if(!search.has('block'))filters.block=automaticBlock
  if(filters.block==='all')filters.block=''
  const departments=options.departments??[]
  if(!departments.some(d=>d._id===filters.departmentId))filters.departmentId=''
  const majors=options.majors.filter(m=>!filters.departmentId || departments.some(d=>d._id===filters.departmentId && d.majors.includes(m._id)))
  if(!majors.some(m=>m._id===filters.majorId))filters.majorId=''
  const termClasses=options.classes.filter(c=>matchesPeriod(c,schoolYear,term) && (!filters.block || String(c.block)===filters.block))
  const offered=new Set(termClasses.map(c=>c.subject))
  const subjects=options.subjects.filter(s=>offered.has(s._id) &&
    ((!filters.majorId&&!filters.departmentId) || majors.some(m=>(!filters.majorId||filters.majorId===m._id) &&
      (s.major===m._id||s.majors?.includes(m._id)))))
  const available=new Set(subjects.map(s=>s._id))
  if(!available.has(filters.subjectId))filters.subjectId=''
  const classes=termClasses.filter(c=>available.has(c.subject)&&(!filters.subjectId||c.subject===filters.subjectId))
  if(!classes.some(c=>c._id===filters.classId))filters.classId=''
  const active=filters
  const update = changes => {
    const next={...active,type:selected,...changes}
    if(!next.block&&automaticBlock)next.block='all'
    setSearch(query(next),{replace:true})
  }
  const params = query({schoolYear,term,...active})
  const revision = version + ':' + check
  const filtered = Object.values(active).some(Boolean)
  const type = Object.hasOwn(types,selected)?selected:'risk'
  const dashboard = useLoad(schoolYear && !warnings ? '/dashboard?'+params : null,revision,{keepPrevious:true})
  const alerts = useLoad(schoolYear ? '/warnings?'+params+'&type='+type : null,revision,{keepPrevious:true})
  const summary = dashboard.data
  function filter(label, key, list) {
    return <label>{label}<select value={active[key] || ''} onChange={e=>update({
      ...Object.fromEntries(order.slice(order.indexOf(key)+1).map(k=>[k,''])),[key]:e.target.value})}>
      <option value="">Tất cả</option>{list.map(i=><option key={i._id} value={i._id}>{i.code ? [i.code,i.name].filter(Boolean).join(' · ') : i.name}{key==='classId'&&schoolYear==='all'&&' · '+period(i.schoolYear,i.term)+' · Block '+(i.block||'—')}</option>)}</select></label>
  }
  return <><div className="page-head"><h1>{warnings?'Cảnh báo điểm danh':'Tổng quan'}</h1>
    {schoolYear && canWrite!==false && <a className="button" href={'/api/export?'+params+(warnings?'&type='+type:'')} download>↓ Xuất Excel</a>}</div>
    <section className="filters">{filter('Bộ môn','departmentId',departments)}{filter('Chuyên ngành','majorId',majors)}
    {filter('Block','block',[{_id:'1',name:'Block 1'},{_id:'2',name:'Block 2'}])}
    {filter('Mã môn','subjectId',subjects)}{filter('Mã lớp','classId',classes)}
    {filtered && <button onClick={()=>setSearch(query({type:selected,block:automaticBlock?'all':''}))}>Xóa lọc</button>}</section>
    {dashboard.error && <p role="alert">{dashboard.error}</p>}{dashboard.loading && <p>Đang tải…</p>}
    {summary && <><div className="metrics">{[['Sinh viên','students'],['Mã lớp','classes'],['Sinh viên có nguy cơ','atRisk'],['Đã trượt điểm danh','failed']].map(([label,key])=>
      <article key={key} className={key==='atRisk' && summary.atRisk ? 'metric-urgent' : undefined}><span>{label}</span><strong>{summary[key]}</strong></article>)}</div><section className="panel"><h2>Theo chuyên ngành</h2>
      <DataTable rows={summary.byMajor} columns={ [['Chuyên ngành','major'],['Sinh viên có nguy cơ','atRisk'],['Đã trượt điểm danh','failed']] }/></section></>}
    <section className="panel"><h2>{warnings?'Danh sách cảnh báo':'Sinh viên cần chú ý'}</h2>
    <div className="tabs">{Object.entries(types).map(([key,name])=><button aria-pressed={type===key} key={key} onClick={()=>update({type:key})}>{name}</button>)}</div>
    {alerts.error ? <p role="alert">{alerts.error}</p> : alerts.loading ? <p>Đang tải…</p> :
    <DataTable rows={alerts.data||[]} columns={[...recordColumns,['Lý do','reason']]}/>}</section></>
}
