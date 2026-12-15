import {activeBlock} from '../period'
import { useSearchParams } from 'react-router-dom'
import DropoutPanel from '../components/ui/DropoutPanel'
import { groupDropouts, priorityFirst } from '../dropout'
import { recordColumns } from '../components/ui/recordColumns'
import { query, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import DataTable from '../components/ui/DataTable'

const types = {dropout:'Cảnh báo bỏ học', risk:'Cảnh báo cấm thi', failed:'Đã trượt / Cấm thi'}
export default function Reports({ warnings = false }) {
  const {canWrite,options,schoolYear,term,version,priority,check} = useWorkspace()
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
  const termClasses=options.classes.filter(c=>c.schoolYear===schoolYear && c.term===term && (!filters.block || String(c.block)===filters.block))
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
  const scoped = useLoad(schoolYear && filtered ? '/warnings?'+params+'&type=dropout' : null, revision, {keepPrevious:true})
  const urgent = filtered ? scoped : priority
  const students = groupDropouts(urgent.data)
  const defaultType = students.length || urgent.loading ? 'dropout' : 'risk'
  const type = Object.hasOwn(types,selected) ? selected : defaultType
  const dashboard = useLoad(schoolYear && !warnings ? '/dashboard?'+params : null,revision,{keepPrevious:true})
  const other = useLoad(schoolYear && type !== 'dropout' ? '/warnings?'+params+'&type='+type : null,revision,{keepPrevious:true})
  const alerts = type === 'dropout' ? urgent : other
  const summary = dashboard.data
  function filter(label, key, list) {
    return <label>{label}<select value={active[key] || ''} onChange={e=>update({
      ...Object.fromEntries(order.slice(order.indexOf(key)+1).map(k=>[k,''])),[key]:e.target.value})}>
      <option value="">Tất cả</option>{list.map(i=><option key={i._id} value={i._id}>{i.code ? [i.code,i.name].filter(Boolean).join(' · ') : i.name}</option>)}</select></label>
  }
  return <><div className="page-head"><h1>{warnings?'Cảnh báo học tập':'Tổng quan'}</h1>
    {schoolYear && canWrite!==false && <a className="button" href={'/api/export?'+params+(warnings?'&type='+type:'')} download>↓ Xuất Excel</a>}</div>
    {!warnings && <DropoutPanel students={students} compact allLink={'/warnings?'+query({...active,block:active.block||(automaticBlock?'all':''),type:'dropout'})}/>}
    {urgent.error && type !== 'dropout' && <p role="alert">Không tải được cảnh báo bỏ học. {urgent.error}</p>}
    <section className="filters">{filter('Ngành','departmentId',departments)}{filter('Chuyên ngành','majorId',majors)}
    {filter('Block','block',[{_id:'1',name:'Block 1'},{_id:'2',name:'Block 2'}])}
    {filter('Mã môn','subjectId',subjects)}{filter('Mã lớp','classId',classes)}
    {filtered && <button onClick={()=>setSearch(query({type:selected,block:automaticBlock?'all':''}))}>Xóa lọc</button>}</section>
    {dashboard.error && <p role="alert">{dashboard.error}</p>}{dashboard.loading && <p>Đang tải…</p>}
    {summary && <><div className="metrics">{[['Cảnh báo bỏ học','dropout'],['Sinh viên','students'],['Lớp môn','classes'],['Cảnh báo cấm thi','atRisk'],['Đã trượt / Cấm thi','failed']].map(([label,key])=>
      <article key={key} className={key==='dropout' && summary.dropout ? 'metric-urgent' : undefined}><span>{label}</span><strong>{summary[key]}</strong></article>)}</div><section className="panel"><h2>Theo chuyên ngành</h2>
      <DataTable rows={summary.byMajor} columns={ [['Chuyên ngành','major'],['Cảnh báo cấm thi','atRisk'],['Đã trượt / Cấm thi','failed']] }/></section></>}
    <section className="panel"><h2>{warnings?'Danh sách cảnh báo':'Sinh viên cần chú ý'}</h2>
    <div className="tabs">{Object.entries(types).map(([key,name])=><button aria-pressed={type===key} key={key} className={key==='dropout' && students.length ? 'tab-priority' : undefined} onClick={()=>update({type:key})}>{name}{key==='dropout' && students.length ? ' ('+students.length+')' : ''}</button>)}</div>
    {alerts.error ? <p role="alert">{alerts.error}</p> : alerts.loading ? <p>Đang tải…</p> :
    warnings && type==='dropout' && students.length ? <DropoutPanel students={students}/> :
    <DataTable rows={priorityFirst(alerts.data)} columns={[...recordColumns,['Lý do','reason']]}/>}</section></>
}
