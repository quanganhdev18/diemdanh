import { useState } from 'react'
import { useWorkspace } from '../context/AuthContext'
import { api } from '../api/http'
import DataTable from '../components/ui/DataTable'
const types = {classes:'Lớp môn',attendance:'Điểm danh',scores:'Điểm'}
export default function ImportPage() {
  const {schoolYear,term,options,refresh,setYear,setTerm} = useWorkspace()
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
    pending.set('commit','true')
    try { const result = await api('/import/'+type,{method:'POST',body:pending})
      const confirmedScope = JSON.stringify([pending.get('schoolYear'),pending.get('term')])
      setReport({ scope: result.committed ? confirmedScope : scope, result });setPending(null)
      if(result.committed){setYear(pending.get('schoolYear'));setTerm(pending.get('term'));refresh()} }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  return <><h1>Import dữ liệu</h1><form className="panel" onSubmit={submit} onChange={clear}><fieldset disabled={busy}>
    <div className="tabs">{Object.entries(types).map(([key,name],i)=><button key={key} type="button" aria-pressed={type===key} onClick={()=>{setType(key);clear()}}>{i+1}. {name}</button>)}</div>
    <div className="filters"><label>Năm học<input key={schoolYear} list="years" name="schoolYear" defaultValue={schoolYear} pattern="[0-9]{4}-[0-9]{4}" placeholder="YYYY-YYYY" required/><datalist id="years">{options.years.map(y=><option key={y}>{y}</option>)}</datalist></label>
    <label>Học kỳ<select key={term} name="term" defaultValue={term}>{['Spring','Summer','Fall'].map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Cách nhập<select name="mode"><option value="fill">Bổ sung ô trống</option><option value="overwrite">Ghi đè</option></select></label></div>
    <label>Nguồn dữ liệu<select value={source} onChange={e=>setSource(e.target.value)}><option value="file">Tệp Excel / CSV</option><option value="url">Google Sheets</option></select></label>
    {source==='file'?<label>Chọn tệp<input required type="file" name="file" accept=".xlsx,.csv"/></label>:<label>Liên kết Google Sheets<input required type="url" name="url"/></label>}
    <button className="primary">Xem trước</button></fieldset></form>
    {error && <p role="alert">{error}</p>}{busy && <p>Đang xử lý…</p>}{preview && <section className="panel"><h2>{preview.committed?'Đã nhập dữ liệu':'Kết quả xem trước'}</h2>
    <p>{preview.summary.total} dòng · {preview.summary.valid} hợp lệ · {preview.summary.invalid} lỗi</p>
    <DataTable rows={preview.rows} columns={ [['Dòng','line'],['Mã SV / Lớp',r=>r.studentCode || r.className],['Mã môn','subjectCode'],['Lỗi',r=>r.errors.join(' · ') || '—']] }/>
    {pending && <button className="primary" disabled={busy || preview.summary.invalid>0} onClick={confirm}>Xác nhận nhập</button>}</section>}</>
}
