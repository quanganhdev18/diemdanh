import {api} from '../api/http'
import {useState} from 'react'
import DataTable from '../components/ui/DataTable'
import { useWorkspace } from '../context/AuthContext'

export default function Notifications({ notices }) {
  const {refresh}=useWorkspace()
  const [error,setError]=useState('')
  async function read(id){
    try{await api('/notifications/'+id+'/read',{method:'PATCH'});refresh()}
    catch(e){setError(e.message)}
  }
  return <>
    <h1>Thông báo</h1>{error&&<p role='alert'>{error}</p>}
    <section className="panel">
      <h2>Lịch sử thông báo</h2>
      {notices.error ? <p role="alert">{notices.error}</p> : notices.loading ? <p>Đang tải…</p> :
        <DataTable rows={[...(notices.data||[])].sort((a,b)=>Number(!!a.readAt)-Number(!!b.readAt))} columns={[
          ['Nội dung','message'],
          ['Ngày tạo',r=>new Date(r.createdAt).toLocaleString('vi-VN')],
          ['Trạng thái',r=>r.readAt?'Đã đọc':<button onClick={()=>read(r._id)}>Đánh dấu đã đọc</button>],
        ]}/>}
    </section>
  </>
}
