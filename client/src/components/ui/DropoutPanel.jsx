import { period } from '../../period'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../../context/AuthContext'

export default function DropoutPanel({ students, compact = false, allLink = "/warnings?type=dropout" }) {
  const {schoolYear, term} = useWorkspace()
  if (!students.length) return null
  const visible = compact ? students.slice(0,3) : students
  return <section className="dropout-panel" aria-label="Ưu tiên liên hệ">
    <div className="dropout-head">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.3 4a2 2 0 0 1 3.4 0l8.1 14a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3zM12 9v4m0 4h.01"/>
      </svg>
      <div><h2>{students.length} sinh viên có cảnh báo bỏ học</h2>
        <p>Ưu tiên liên hệ · {period(schoolYear,term)}</p></div>
      {compact && <Link to={allLink} className="button">Xem tất cả →</Link>}
    </div>
    <ul>{visible.map(student => <li key={student.id}>
      {student.profileAllowed===false?<strong>{student.name} · {student.code}</strong>:<Link to={'/students/'+student.id}><strong>{student.name}</strong>
        <span>{[student.code,student.group].filter(Boolean).join(' · ')}</span></Link>}
      <div>{student.level&&<strong>{student.level}</strong>}{[...student.reasons].map(reason => <p key={reason}>{reason}</p>)}
        {!compact && <div className="priority-classes">{[...student.courses].map(([id,name]) =>
          <Link key={id} to={'/classes/'+id}>{name}</Link>)}</div>}
      </div>
      {student.profileAllowed!==false&&<Link className="student-link" to={'/students/'+student.id} aria-label={'Xem hồ sơ '+student.name}>Hồ sơ →</Link>}
    </li>)}</ul>
  </section>
}
