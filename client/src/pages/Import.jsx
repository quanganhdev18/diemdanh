import { useState } from 'react'
import { useWorkspace } from '../context/AuthContext'
import { api } from '../api/http'
import DataTable from '../components/ui/DataTable'
import ImportHistory from './ImportHistory'

const actions = { added:'Thêm mới', overwritten:'Cập nhật', kept:'Bỏ qua', invalid:'Lỗi' }
const statuses = { present:'Có mặt', absent:'Vắng', makeup:'Bù' }
const labels = {
  name:'Tên môn', convertedCode:'Mã chuyển đổi', externalId:'Mã ngoài', description:'Mô tả',
  shift:'Ca', startDate:'Bắt đầu', endDate:'Kết thúc', teacher:'Giảng viên', room:'Phòng',
  declaredSize:'Sĩ số', fullName:'Họ tên', loginCode:'Mã đăng nhập', group:'Lớp SV', area:'Khu vực',
  status:'Điểm danh', note:'Ghi chú', lessonNote:'Ghi chú buổi', componentScore:'Thành phần', examScore:'Thi',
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
  return <>{actions[row.action]}{row.changes.filter(c => c.blocked).map(c =>
    <small key={c.field}>{labels[c.field]} · Giữ dữ liệu mới hơn</small>)}</>
}
const types = {classes:'Lớp môn',attendance:'Điểm danh',scores:'Điểm'}
export default function ImportPage() {
  const {schoolYear,term,options,refresh,setYear,setTerm} = useWorkspace()
  const [today] = useState(() => new Date(Date.now()+7*3600000).toISOString().slice(0,10))
  const [history,setHistory] = useState(false)
  const [type,setType] = useState('classes')
  const [source,setSource] = useState('file')
  const [report,setReport] = useState(null)
  const scope = JSON.stringify([schoolYear,term])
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
    try { const result = await api('/import/'+type,{method:'POST',body:data}); setReport({scope,result});setPending(data) }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  async function confirm() {
    setBusy(true)
    setError('')
    pending.set('commit','true')
    pending.set('previewId', preview.previewId)
    try { const result = await api('/import/'+type,{method:'POST',body:pending})
      const confirmedScope = JSON.stringify([pending.get('schoolYear'),pending.get('term')])
      setReport({ scope: result.committed ? confirmedScope : scope, result });setPending(null)
      if(result.committed){setYear(pending.get('schoolYear'));setTerm(pending.get('term'));refresh()} }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  return <><h1>Import dữ liệu</h1>
    <div className="tabs">
      <button disabled={busy} aria-pressed={!history} onClick={()=>setHistory(false)}>Nhập dữ liệu</button>
      <button disabled={busy} aria-pressed={history} onClick={()=>{clear();setHistory(true)}}>Lịch sử import</button>
    </div>
    {history ? <ImportHistory types={types}/> : <><form className="panel" onSubmit={submit} onChange={clear}><fieldset disabled={busy}>
    <div className="tabs">{Object.entries(types).map(([key,name],i)=><button key={key} type="button" aria-pressed={type===key} onClick={()=>{setType(key);clear()}}>{i+1}. {name}</button>)}</div>
    <div className="filters"><label>Năm học<input key={schoolYear} list="years" name="schoolYear" defaultValue={schoolYear} pattern="[0-9]{4}-[0-9]{4}" placeholder="YYYY-YYYY" required/><datalist id="years">{options.years.map(y=><option key={y}>{y}</option>)}</datalist></label>
    <label>Học kỳ<select key={term} name="term" defaultValue={term}>{['Spring','Summer','Fall'].map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Ngày dữ liệu<input type="date" name="dataDate" required
      defaultValue={today}/></label>
    <label>Cách nhập<select name="mode"><option value="fill">Bổ sung ô trống</option><option value="overwrite">Ghi đè</option></select></label></div>
    <p>Chọn ngày chốt dữ liệu của file. File cũ chỉ bổ sung thông tin còn thiếu. Ngày upload được ghi tự động theo giờ Việt Nam.</p>
    <label>Nguồn dữ liệu<select value={source} onChange={e=>setSource(e.target.value)}><option value="file">Tệp Excel / CSV</option><option value="url">Google Sheets</option></select></label>
    {source==='file'?<label>Chọn tệp<input required type="file" name="file" accept=".xlsx,.csv"/></label>:<label>Liên kết Google Sheets<input required type="url" name="url"/></label>}
    <button className="primary">Xem trước</button></fieldset></form>
    {error && <p role="alert">{error}</p>}{busy && <p>Đang xử lý…</p>}{preview && <section className="panel"><h2>{preview.committed?'Đã nhập dữ liệu':'Kết quả xem trước'}</h2>
    <p>{preview.summary.total} dòng · {preview.summary.added} thêm mới · {preview.summary.overwritten} cập nhật · {preview.summary.kept} bỏ qua · {preview.summary.invalid} lỗi</p>
    {preview.summary.blocked > 0 && <p>{preview.summary.blocked} dòng có thông tin mới hơn được giữ lại.</p>}
    <DataTable rows={preview.rows} columns={[
      ['Dòng','line'], ['Mã SV','studentCode'], ['Lớp môn','className'], ['Mã môn','subjectCode'],
      ...(type==='attendance' ? [['Ngày học',r=>r.date?.slice(0,10).split('-').reverse().join('/')],['Ca','shift']] : []),
      ['Dữ liệu cũ',r=>values(r,'before')], ['Trong file',r=>values(r,'incoming')], ['Sau khi nhập',r=>r.errors.length?'—':values(r,'after')], ['Xử lý',decision],
    ]}/>
    {pending && <button className="primary" disabled={busy || preview.summary.invalid>0} onClick={confirm}>Xác nhận nhập</button>}
    </section>}</>}</>
}
