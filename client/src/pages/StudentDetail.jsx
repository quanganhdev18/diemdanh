import Transfers from '../components/Transfers'
import Standing from '../components/Standing'
import {period} from '../period'
import { useParams, Link } from 'react-router-dom'
import { useWorkspace } from '../context/AuthContext'
import { useLoad, query } from '../api/http'
import { groupDropouts, priorityFirst } from '../dropout'
import DataTable from '../components/ui/DataTable'
import { recordColumns } from '../components/ui/recordColumns'
const attendance = {present:'Có mặt', absent:'Vắng', makeup:'Bù'}
export default function Detail({course}) {
  const {id} = useParams()
  const {schoolYear,term,version,options} = useWorkspace()
  const entity = options.classes.find(c=>c._id===id)
  const year = course ? entity?.schoolYear : schoolYear
  const result = useLoad(year ? '/records?'+query({schoolYear:year,term:course?entity.term:term,[course?'classId':'studentId']:id}):null,version)
  const scope='?'+query({schoolYear,term})
  const student = useLoad(!course ? '/catalog/students/'+id+scope : null,version)
  const history = useLoad(!course ? '/catalog/students/'+id+'/history'+scope:null,version)
  const rows = priorityFirst(result.data)
  const risk = !course && groupDropouts(rows)[0]
  return <><Link to="/catalog">← Danh sách</Link><h1>{course ? 'Lớp môn '+(entity?.name ?? '') : student.data?.fullName || 'Chi tiết sinh viên'}</h1>
    <p>{course ? period(year,entity?.term) : [student.data?.code,options.groups.find(g=>g._id===student.data?.group)?.code].filter(Boolean).join(' · ')}</p>
    {(result.error || student.error) && <p role="alert">{result.error || student.error}</p>}
    {risk && <section className="dropout-panel dropout-detail">
      <h2>Cảnh báo bỏ học</h2>
      {[...risk.reasons].map(reason=><p key={reason}>{reason}</p>)}
    </section>}
    {!course && student.data && <Standing key={id+student.data.updatedAt} student={student.data}/>}
    {!course && student.data && <Transfers key={id+student.data.updatedAt} student={student.data}/>}
    {result.loading ? <p>Đang tải…</p> : <section className="panel"><h2>{course?'Danh sách sinh viên':'Kết quả học tập'}</h2>
    <DataTable rows={rows} columns={[...recordColumns,['Thành phần','componentScore'],['Thi','examScore'],['Tổng kết','finalScore']]}/></section>}
    {history.error && <p role="alert">{history.error}</p>}
    {history.data && <section className="panel"><h2>Lịch sử học tập</h2>
      <DataTable rows={history.data} columns={[[ 'Học kỳ','period'],['Block','block'],['Lớp môn','className'],['Mã môn','subject'],['Tên môn','name'],['Kết quả','status'],['Lần học','history']]}/>
    </section>}
    {!course && rows.map(row=><section className="panel" key={row.classId}><h2>Điểm danh · {row.className}</h2><div className="sessions">{row.sessions.map((s,i)=>
      <div key={i}><small>Buổi {i+1}</small><b>{attendance[s] || 'Chưa học'}</b></div>)}</div></section>)}</>
}
