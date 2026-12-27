import {absenceLabel} from '../../absence'
import { Link } from 'react-router-dom'
export const recordColumns = [
  ['Mã SV',r=>r.profileAllowed===false?r.studentCode:<Link to={'/students/'+r.studentId}>{r.studentCode}</Link>],['Họ tên','fullName'],
  ['Khóa','cohort'],['Học kỳ','period'],['Block','block'],['Mã môn','subjectCode'],['Mã lớp',r=><Link to={'/classes/'+r.classId}>{r.className}</Link>],
  ['Vắng',absenceLabel],['Trạng thái',r=><><span className="badge">{r.status}</span></>]]
