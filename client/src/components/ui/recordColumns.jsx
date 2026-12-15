import { Link } from 'react-router-dom'
export const recordColumns = [
  ['Mã SV',r=>r.profileAllowed===false?r.studentCode:<Link to={'/students/'+r.studentId}>{r.studentCode}</Link>],['Họ tên','fullName'],
  ['Lớp sinh viên','groupCode'],['Lớp môn',r=><Link to={'/classes/'+r.classId}>{r.className}</Link>],
  ['Vắng',r=>r.absences+'/'+r.totalSessions],['Điểm danh','attendanceState'],['Trạng thái',r=><>{r.dropout && <span className="dropout-tag">{r.dropoutLevel||'Cảnh báo bỏ học'}</span>}<span className="badge">{r.status}</span></>]]
