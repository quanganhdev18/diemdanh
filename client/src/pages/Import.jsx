import { useState } from 'react'
import { useWorkspace } from '../context/AuthContext'
import { api } from '../api/http'
import DataTable from '../components/ui/DataTable'
import PeriodOptions from '../components/PeriodOptions'
import {activeBlock,periodId,hasDates,vietnamDate} from '../period'
import ImportHistory from './ImportHistory'

const actions = { added:'Thêm mới', overwritten:'Cập nhật', kept:'Bỏ qua', invalid:'Lỗi' }
const statuses = { present:'Có mặt', absent:'Vắng', makeup:'Đã điểm danh bù' }
const labels = {
  totalSessions:'Số buổi',maxAbsences:'Vắng tối đa',makeupLimit:'Bù tối đa',name:'Tên môn', convertedCode:'Mã chuyển đổi', externalId:'Mã ngoài', description:'Mô tả',
  shift:'Ca', startDate:'Bắt đầu', endDate:'Kết thúc', teacher:'Giảng viên',
  declaredSize:'Sĩ số', fullName:'Họ tên', loginCode:'Mã đăng nhập', major:'Chuyên ngành', cohort:'Khóa',
  status:'Điểm danh', note:'Ghi chú', lessonNote:'Ghi chú buổi',
}
function values(row, key) {
  return row.changes.map(({field, ...change}, index) => {
    let value = change[key] ?? '—'
    if (field === 'status') value = statuses[value] || value
    if (field.endsWith('Date') && value !== '—') value = value.slice(0,10).split('-').reverse().join('/')
    return <div key={index}>{labels[field]} · {value}</div>
  })
}
function decision(row) {
  if (row.errors.length) return row.errors.join(' · ')
  return <>{actions[row.action]}{row.warning && <small>{row.warning}</small>}{row.changes.filter(c => c.blocked).map(c =>
    <small key={c.field}>{labels[c.field]} · Giữ dữ liệu mới hơn</small>)}</>
}
const types = {classes:'Mã lớp',attendance:'Điểm danh'}
export default function ImportPage() {
  const {schoolYear,term,options,refresh,setYear,setTerm} = useWorkspace()
  const today=vietnamDate()
  const [history,setHistory] = useState(false)
  const [chosen,choose]=useState('')
  const periods=options.periods??[]
  const selected=periods.find(p=>periodId(p)===(chosen||periodId({schoolYear,term})))
  const schedule=hasDates(selected)?selected:undefined
  const {schoolYear:range='',term:semester=''}=schedule??{}
  const [manualBlock,setBlock]=useState(null)
  const block=manualBlock??activeBlock(schedule,today)
  const [subject,setSubject] = useState('')
  const [course,setCourse] = useState('')
  const subjects = options.subjects
  const classes = options.classes.filter(c=>c.schoolYear===range && c.term===semester &&
    (!block || String(c.block)===block) && (!subject || c.subject===subject))
  function resetSubjects(){setSubject('');setCourse('')}
  const [report,setReport] = useState(null)
  const scope = JSON.stringify([range,semester,block,subject,course])
  const preview = report?.scope === scope ? report.result : null
  const [pending,setPending] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  function clear() {setReport(null);setPending(null);setError('')}
  async function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    clear()
    setBusy(true)
    try { const result = await api('/import/auto',{method:'POST',body:data}); setReport({scope,result});setPending(data) }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  async function confirm() {
    setBusy(true)
    setError('')
    pending.set('commit','true')
    pending.set('previewId', preview.previewId)
    try { const result = await api('/import/auto',{method:'POST',body:pending})
      setReport({scope,result});setPending(null)
      if(result.committed){setYear(pending.get('schoolYear'));setTerm(pending.get('term'));refresh()} }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  return <><h1>Import dữ liệu</h1>
    <div className="tabs">
      <button disabled={busy} aria-pressed={!history} onClick={()=>setHistory(false)}>Nhập dữ liệu</button>
      <button disabled={busy} aria-pressed={history} onClick={()=>{clear();setHistory(true)}}>Lịch sử import</button>
    </div>
    {history ? <ImportHistory types={types}/> : <><form className="panel" onSubmit={submit} onChange={clear}><fieldset disabled={busy}>
    <input type="hidden" name="schoolYear" value={range}/>
    <input type="hidden" name="term" value={semester}/>
    {!schedule&&<p>Chọn kỳ có lịch hoặc bổ sung ngày trong mục Học kỳ trước khi nhập.</p>}
    <div className="filters">
    <label>Học kỳ<select required value={periodId(schedule)} onChange={e=>{choose(e.target.value);setBlock(null);resetSubjects()}}>
      <PeriodOptions periods={periods} scheduledOnly empty="Chọn học kỳ"/>
    </select></label>
    <label>Block<select name="block" value={block} onChange={e=>{setBlock(e.target.value);resetSubjects()}}><option value="">Theo tệp</option><option value="1">Block 1</option><option value="2">Block 2</option></select></label>
    <label>Mã môn<select name="subjectId" value={subject} onChange={e=>{setSubject(e.target.value);setCourse('')}}><option value="">Theo tệp</option>{subjects.map(s=><option key={s._id} value={s._id}>{s.code} · {s.name}</option>)}</select></label>
    <label>Mã lớp<select name="classId" value={course} onChange={e=>setCourse(e.target.value)}><option value="">Theo tệp</option>{classes.map(c=><option key={c._id} value={c._id}>{c.name} · {options.subjects.find(s=>s._id===c.subject)?.code} {c.block && '· Block '+c.block}</option>)}</select></label>
    <label>Ngày chốt dữ liệu<input max={today} type="date" name="dataDate" required
      defaultValue={today}/></label>
    <label>Cách nhập<select name="mode"><option value="fill">Bổ sung ô trống</option><option value="overwrite">Ghi đè</option></select></label></div>
    <p>Chọn ngày chốt dữ liệu của file. File cũ chỉ bổ sung thông tin còn thiếu. Ngày tải lên được ghi tự động theo giờ Việt Nam.</p>
    <p>Nếu mã môn chưa có, hãy tạo môn trước hoặc thêm hai cột Số buổi và Vắng tối đa trong tệp mã lớp.</p>
    <p>Điểm danh dùng Mã môn và Mã lớp (COM1031.01). Với sinh viên mới, thêm Chuyên ngành và Khóa (K20). Giảng viên xác nhận bù trong hồ sơ sinh viên.</p>
    <label>Chọn Excel hoặc CSV · Tự nhận diện mã lớp hoặc điểm danh<input required type="file" name="file" accept=".xlsx,.csv"/></label>
    <button className="primary" disabled={!schedule}>Xem trước</button></fieldset></form>
    {error && <p role="alert">{error}</p>}{busy && <p>Đang xử lý…</p>}{preview && <section className="panel"><h2>{preview.committed?'Đã nhập dữ liệu':'Kết quả xem trước'} · {types[preview.type]}</h2>
    <p>{preview.summary.total} dòng · {preview.summary.added} thêm mới · {preview.summary.overwritten} cập nhật · {preview.summary.kept} bỏ qua · {preview.summary.invalid} lỗi</p>
    {preview.summary.blocked > 0 && <p>{preview.summary.blocked} dòng có thông tin mới hơn được giữ lại.</p>}
    <DataTable rows={preview.rows} columns={[
      ['Dòng','line'],['Block',r=>r.block||'Chưa có'], ['Mã SV','studentCode'], ['Mã lớp','className'], ['Mã môn','subjectCode'],
      ...(preview.type==='attendance' ? [['Ngày học',r=>r.date?.slice(0,10).split('-').reverse().join('/')],['Ca','shift']] : []),
      ['Dữ liệu cũ',r=>values(r,'before')], ['Trong file',r=>values(r,'incoming')], ['Sau khi nhập',r=>r.errors.length?'—':values(r,'after')], ['Xử lý',decision],
    ]}/>
    {pending && <button className="primary" disabled={busy || preview.summary.invalid>0} onClick={confirm}>Xác nhận nhập</button>}
    </section>}</>}</>
}
