import {Link} from 'react-router-dom'
import {api,useLoad} from '../api/http'
import {useState} from 'react'
import DataTable from '../components/ui/DataTable'
import DropoutPanel from '../components/ui/DropoutPanel'
import { useWorkspace } from '../context/AuthContext'
import { orderNotices } from '../dropout'

export default function Notifications({ notices }) {
  const { priority, dropouts,refresh,canWrite,version,check } = useWorkspace()
  const alerts=useLoad(canWrite?'/catalog/standing-alerts':null,version+':'+check,{keepPrevious:true})
  const [error,setError]=useState('')
  async function read(id){
    try{await api('/notifications/'+id+'/read',{method:'PATCH'});refresh()}
    catch(e){setError(e.message)}
  }
  return <>
    <h1>Thông báo</h1>{error&&<p role='alert'>{error}</p>}
    {priority.loading && <p>Đang kiểm tra cảnh báo bỏ học…</p>}
    {priority.error && <p role="alert">Không tải được cảnh báo bỏ học. {priority.error}</p>}
    <DropoutPanel students={dropouts}/>
    {alerts.error && <p role="alert">{alerts.error}</p>}
    {alerts.data?.length>0 && <section className="panel"><h2>Cảnh báo bảo lưu và thôi học</h2>
      <DataTable rows={alerts.data} columns={[
        ['Mã SV',s=><Link to={'/students/'+s._id}>{s.code}</Link>],['Họ tên','fullName'],['Cần xử lý','leaveWarning'],
      ]}/>
    </section>}
    <section className="panel">
      <h2>Lịch sử thông báo</h2>
      {notices.error ? <p role="alert">{notices.error}</p> : notices.loading ? <p>Đang tải…</p> :
        <DataTable rows={orderNotices(notices.data)} columns={[
          ['Nội dung',r=><>{r.type==='dropout_risk' && <span className="dropout-tag">Cảnh báo bỏ học</span>}{r.message?.replace(/nguy cơ/gi,'Cảnh báo')}</>],
          ['Ngày tạo',r=>new Date(r.createdAt).toLocaleString('vi-VN')],
          ['Trạng thái',r=>r.readAt?'Đã đọc':<button onClick={()=>read(r._id)}>Đánh dấu đã đọc</button>],
        ]}/>}
    </section>
  </>
}
