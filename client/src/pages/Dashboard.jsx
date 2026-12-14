import { useSearchParams } from 'react-router-dom'
import DropoutPanel from '../components/ui/DropoutPanel'
import { groupDropouts, priorityFirst } from '../dropout'
import { recordColumns } from '../components/ui/recordColumns'
import { query, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import DataTable from '../components/ui/DataTable'

const types = {dropout:'Nguy cơ bỏ học', risk:'Nguy cơ trượt môn', failed:'Trượt / cấm thi'}
export default function Reports({ warnings = false }) {
  const {canWrite,options,schoolYear,term,version,priority,check} = useWorkspace()
  const [search, setSearch] = useSearchParams()
  const selected = search.get('type')
  const filters = Object.fromEntries(['classId','subjectId','majorId','groupId','block'].map(key=>[key,search.get(key) || '']))
  const update = changes => setSearch(query({...filters,type:selected,...changes}), {replace:true})
  const subjects = options.subjects.filter(s=>!filters.majorId || s.major === filters.majorId)
  const classes = options.classes.filter(c=>c.schoolYear === schoolYear && c.term === term && (!filters.block || String(c.block)===filters.block) &&
    (!filters.subjectId || c.subject === filters.subjectId) && (!filters.majorId || subjects.some(s=>s._id===c.subject)))
  const active = {...filters, classId:classes.some(c=>c._id===filters.classId) ? filters.classId : ''}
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
      ...(key==='majorId'?{subjectId:'',classId:'',groupId:''}:['subjectId','block'].includes(key)?{classId:''}:{}),[key]:e.target.value})}>
      <option value="">Tất cả</option>{list.map(i=><option key={i._id} value={i._id}>{i.code ? [i.code,i.name].filter(Boolean).join(' · ') : i.name}</option>)}</select></label>
  }
  return <><div className="page-head"><h1>{warnings?'Cảnh báo học vụ':'Tổng quan'}</h1>
    {schoolYear && canWrite!==false && <a className="button" href={'/api/export?'+params+(warnings?'&type='+type:'')} download>↓ Xuất Excel</a>}</div>
    {!warnings && <DropoutPanel students={students} compact allLink={'/warnings?'+query({...active,type:'dropout'})}/>}
    {urgent.error && type !== 'dropout' && <p role="alert">Không tải được cảnh báo bỏ học. {urgent.error}</p>}
    <section className="filters">{filter('Chuyên ngành','majorId',options.majors)}{filter('Môn','subjectId',subjects)}
    {filter('Block','block',[{_id:'1',name:'Block 1'},{_id:'2',name:'Block 2'}])}
    {filter('Lớp môn','classId',classes)}{filter('Lớp sinh viên','groupId',options.groups.filter(g=>!filters.majorId || g.major===filters.majorId))}
    {filtered && <button onClick={()=>setSearch(selected?{type:selected}:{})}>Xóa lọc</button>}</section>
    {dashboard.error && <p role="alert">{dashboard.error}</p>}{dashboard.loading && <p>Đang tải…</p>}
    {summary && <><div className="metrics">{[['Nguy cơ bỏ học','dropout'],['Sinh viên','students'],['Lớp môn','classes'],['Nguy cơ trượt','atRisk'],['Trượt / cấm thi','failed']].map(([label,key])=>
      <article key={key} className={key==='dropout' && summary.dropout ? 'metric-urgent' : undefined}><span>{label}</span><strong>{summary[key]}</strong></article>)}</div><section className="panel"><h2>Theo chuyên ngành</h2>
      <DataTable rows={summary.byMajor} columns={ [['Chuyên ngành','major'],['Nguy cơ trượt','atRisk'],['Trượt / cấm thi','failed']] }/></section></>}
    <section className="panel"><h2>{warnings?'Danh sách cảnh báo':'Sinh viên cần chú ý'}</h2>
    <div className="tabs">{Object.entries(types).map(([key,name])=><button aria-pressed={type===key} key={key} className={key==='dropout' && students.length ? 'tab-priority' : undefined} onClick={()=>update({type:key})}>{name}{key==='dropout' && students.length ? ' ('+students.length+')' : ''}</button>)}</div>
    {alerts.error ? <p role="alert">{alerts.error}</p> : alerts.loading ? <p>Đang tải…</p> :
    warnings && type==='dropout' && students.length ? <DropoutPanel students={students}/> :
    <DataTable rows={priorityFirst(alerts.data)} columns={[...recordColumns,['Lý do','reason']]}/>}</section></>
}
