import {api} from '../api/http'
import {useState} from 'react'
import DataTable from '../components/ui/DataTable'
import DropoutPanel from '../components/ui/DropoutPanel'
import { useWorkspace } from '../context/AuthContext'
import { orderNotices } from '../dropout'

export default function Notifications({ notices }) {
  const { priority, dropouts,refresh } = useWorkspace()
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
