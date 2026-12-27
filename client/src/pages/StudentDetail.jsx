import {absenceLabel} from '../absence'
import {historyActor} from '../historyActor'
import PreviousCode from '../components/PreviousCode'
import Transfers from '../components/Transfers'
import {period} from '../period'
import { useParams, Link } from 'react-router-dom'
import { useWorkspace } from '../context/AuthContext'
import { useLoad, query } from '../api/http'
import {Fragment,useState} from 'react'
import {api} from '../api/http'
import DataTable from '../components/ui/DataTable'
import { recordColumns } from '../components/ui/recordColumns'
const attendance = {present:'Có mặt', absent:'Vắng', makeup:'Đã điểm danh bù'}
export default function Detail({course}) {
  const {id} = useParams()
  const {schoolYear,term,version,options} = useWorkspace()
  const entity = options.classes.find(c=>c._id===id)
  const year = course ? entity?.schoolYear : schoolYear
  const result = useLoad(year ? '/records?'+query({schoolYear:year,term:course?entity.term:term,[course?'classId':'studentId']:id}):null,version)
  const scope='?'+query({schoolYear,term})
  const student = useLoad(!course ? '/catalog/students/'+id+scope : null,version)
  const history = useLoad(!course ? '/catalog/students/'+id+'/history'+scope:null,version)
  const rows = result.data||[]
  return <><Link to="/catalog">← Danh sách</Link><h1>{course ? 'Mã lớp '+(entity?.name ?? '') : student.data?.fullName || 'Chi tiết sinh viên'}</h1>
    <p>{course ? period(year,entity?.term) : [student.data?.code,student.data?.cohort].filter(Boolean).join(' · ')}</p>
    {!course && student.data && <p>Trạng thái sinh viên · {options.studentStatuses?.[student.data.studentStatus]
      ? student.data.studentStatus+' · '+options.studentStatuses[student.data.studentStatus] : 'Chưa cập nhật'}</p>}
    {(result.error || student.error) && <p role="alert">{result.error || student.error}</p>}

    {!course && student.data && <Fragment key={id+':'+student.data.updatedAt}>
      <PreviousCode student={student.data}/>
      <Transfers rows={rows} student={student.data}/>
    </Fragment>}
    {result.loading ? <p>Đang tải…</p> : <section className="panel"><h2>{course?'Danh sách sinh viên':schoolYear==='all'?'Điểm danh tất cả học kỳ':'Điểm danh trong kỳ'}</h2>
    <DataTable rows={rows} columns={recordColumns}/></section>}
    {history.error && <p role="alert">{history.error}</p>}
    {history.data && <section className="panel"><h2>Lịch sử điểm danh theo môn</h2>
      <DataTable rows={history.data} columns={[[ 'Mã SV','studentCode'],['Học kỳ','period'],['Block','block'],['Mã lớp','className'],['Mã môn','subject'],['Tên môn','name'],['Vắng',absenceLabel],['Đã bù','makeups'],['Trạng thái','status']]}/>
    </section>}
    {!course && rows.map(row=><Sessions key={row.enrollmentId} row={row}/>)}</>
}
function Sessions({row}){
  const {refresh,canWrite}=useWorkspace()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function change(s,action,reason){
    if(action!=='reason'&&!window.confirm(action==='restore'?'Chuyển buổi vắng sang Có mặt?':'Xác nhận bù một lần cho lý do “'+s.absenceReason+'”?'))return
    setBusy(true)
    try{await api('/attendance/'+row.enrollmentId,{method:'PATCH',body:{date:s.date,shift:s.shift,action,reason}});refresh()}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <section className="panel"><h2>Điểm danh · {row.className} · {row.period} · Block {row.block||'—'}</h2>
    {error&&<p role="alert">{error}</p>}
    <DataTable rows={row.details} columns={[
      ['Ngày học',s=>new Date(s.date).toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'})],
      ['Ca','shift'],['Trạng thái',s=>attendance[s.status]],
      ['Lý do vắng',s=>s.status==='absent'&&(canWrite||row.canMakeup)?<select aria-label="Lý do vắng" disabled={busy} value={s.absenceReason||''} onChange={e=>change(s,'reason',e.target.value)}>
        <option value="" disabled>Chọn lý do</option>{['Ốm','Việc gia đình','Trùng lịch','Sự cố di chuyển','Không có lý do','Khác'].map(r=><option key={r}>{r}</option>)}</select>:s.absenceReason],
      ['Thao tác',s=>s.status==='absent'&&(canWrite||row.canMakeup)&&<div className="actions">
        <button disabled={busy} onClick={()=>change(s,'restore')}>Khôi phục điểm danh</button>
        {row.canMakeup&&<button disabled={busy||!s.absenceReason||row.makeups>0} onClick={()=>change(s,'makeup')}>Điểm danh bù</button>}</div>]
    ]}/>
    {row.corrections?.length>0&&<details><summary>Lịch sử điều chỉnh</summary>{row.corrections.map((c,i)=><p key={i}>{new Date(c.at).toLocaleString('vi-VN')} · {historyActor(c)} · {new Date(c.date).toLocaleDateString('vi-VN')} · Ca {c.shift} · {attendance[c.to]} · {c.reason}</p>)}</details>}
  </section>
}
