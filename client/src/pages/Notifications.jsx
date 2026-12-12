import DataTable from '../components/ui/DataTable'
import DropoutPanel from '../components/ui/DropoutPanel'
import { useWorkspace } from '../context/AuthContext'
import { orderNotices } from '../dropout'

export default function Notifications({ notices }) {
  const { priority, dropouts } = useWorkspace()
  return <>
    <h1>Thông báo</h1>
    {priority.loading && <p>Đang kiểm tra nguy cơ bỏ học…</p>}
    {priority.error && <p role="alert">Không tải được cảnh báo bỏ học. {priority.error}</p>}
    <DropoutPanel students={dropouts}/>
    <section className="panel">
      <h2>Lịch sử thông báo</h2>
      {notices.error ? <p role="alert">{notices.error}</p> : notices.loading ? <p>Đang tải…</p> :
        <DataTable rows={orderNotices(notices.data)} columns={[
          ['Nội dung',r=><>{r.type==='dropout_risk' && <span className="dropout-tag">Nguy cơ bỏ học</span>}{r.message}</>],
          ['Ngày tạo',r=>new Date(r.createdAt).toLocaleString('vi-VN')],
          ['Trạng thái',r=>r.readAt?'Đã đọc':'Chưa đọc'],
        ]}/>}
    </section>
  </>
}
