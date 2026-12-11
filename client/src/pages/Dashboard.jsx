import { useState } from 'react'
import { recordColumns } from '../components/ui/recordColumns'
import { query, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import DataTable from '../components/ui/DataTable'

const types = {risk:'Nguy cơ trượt môn', failed:'Trượt / cấm thi', dropout:'Nguy cơ bỏ học'}
export default function Reports({ warnings = false }) {
  const {options,schoolYear,term,version} = useWorkspace()
  const [filters,setFilters] = useState({})
  const [type,setType] = useState('risk')
  const subjects = options.subjects.filter(s=>!filters.majorId || s.major === filters.majorId)
  const classes = options.classes.filter(c=>c.schoolYear === schoolYear && c.term === term &&
    (!filters.subjectId || c.subject === filters.subjectId) && (!filters.majorId || subjects.some(s=>s._id===c.subject)))
  const active = {...filters, classId:classes.some(c=>c._id===filters.classId) ? filters.classId : ''}
  const params = query({schoolYear,term,...active})
  const dashboard = useLoad(schoolYear && !warnings ? '/dashboard?'+params : null,version)
  const alerts = useLoad(schoolYear ? '/warnings?'+params+'&type='+type : null,version)
  const summary = dashboard.data
  function filter(label, key, list) {
    return <label>{label}<select value={active[key] || ''} onChange={e=>setFilters(f=>({...f,
      ...(key==='majorId'?{subjectId:'',classId:''}:key==='subjectId'?{classId:''}:{}),[key]:e.target.value}))}>
      <option value="">Tất cả</option>{list.map(i=><option key={i._id} value={i._id}>{i.code ? [i.code,i.name].filter(Boolean).join(' · ') : i.name}</option>)}</select></label>
  }
  return <><div className="page-head"><h1>{warnings?'Cảnh báo học vụ':'Tổng quan'}</h1>
    {schoolYear && <a className="button" href={'/api/export?'+params+(warnings?'&type='+type:'')} download>↓ Xuất Excel</a>}</div>
    <section className="filters">{filter('Chuyên ngành','majorId',options.majors)}{filter('Môn','subjectId',subjects)}
    {filter('Lớp môn','classId',classes)}{filter('Lớp sinh viên','groupId',options.groups)}</section>
    {dashboard.error && <p role="alert">{dashboard.error}</p>}{dashboard.loading && <p>Đang tải…</p>}
    {summary && <><div className="metrics">{[['Sinh viên','students'],['Lớp môn','classes'],['Nguy cơ trượt','atRisk'],['Trượt / cấm thi','failed'],['Nguy cơ bỏ học','dropout']].map(([label,key])=>
      <article key={key}><span>{label}</span><strong>{summary[key]}</strong></article>)}</div><section className="panel"><h2>Theo chuyên ngành</h2>
      <DataTable rows={summary.byMajor} columns={ [['Chuyên ngành','major'],['Nguy cơ trượt','atRisk'],['Trượt / cấm thi','failed']] }/></section></>}
    <section className="panel"><h2>{warnings?'Danh sách cảnh báo':'Sinh viên cần chú ý'}</h2>
    <div className="tabs">{Object.entries(types).map(([key,name])=><button aria-pressed={type===key} key={key} onClick={()=>setType(key)}>{name}</button>)}</div>
    {alerts.error ? <p role="alert">{alerts.error}</p> : alerts.loading ? <p>Đang tải…</p> :
    <DataTable rows={alerts.data} columns={[...recordColumns,['Lý do','reason']]}/>}</section></>
}
