import {historyActor} from '../historyActor'
import { useState } from 'react'
import { api, query, useLoad } from '../api/http'
import { useWorkspace } from '../context/AuthContext'
import PeriodOptions from '../components/PeriodOptions'
import {period} from '../period'
import DataTable from '../components/ui/DataTable'

const dateTime = date => new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

export default function ImportHistory({ types }) {
  const { user, version, refresh, options } = useWorkspace()
  const [filters, setFilters] = useState({ page: 1 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { data, loading, error: loadError } = useLoad('/import/history?' + query(filters), version)
  function filter(e) {
    setFilters({ ...filters, [e.target.name]: e.target.value, page: 1 })
  }
  async function undo(item) {
    if (!window.confirm('Hoàn tác ' + (item.filename || types[item.type]) + ' lúc ' + dateTime(item.uploadedAt) + '?')) return
    setBusy(true)
    setError('')
    try {
      await api('/import/history/' + item._id + '/undo', { method: 'POST' })
      refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  function status(item) {
    if (item.undoneAt) return 'Đã hoàn tác · ' + historyActor({
      by:item.undoneBy,fullName:item.undoneByFullName,email:item.undoneByEmail,
    }) + ' · ' + dateTime(item.undoneAt)
    if (!item.changedDocuments) return 'Không thay đổi'
    if (user.role !== 'super_admin') return 'Đã nhập'
    return <button disabled={busy} onClick={() => undo(item)}>Hoàn tác</button>
  }
  const columns = [
    ['Tên tệp','filename'],['Trạng thái', status],['Ngày tải lên', r => dateTime(r.uploadedAt)], ['Tài khoản','username'],
    ['Người nhập',historyActor],['Block','block'],['Môn',r=>r.subjects?.join(', ')],['Mã lớp',r=>r.classes?.join(', ')],
    ['Ngày chốt dữ liệu', r => r.dataDate.split('-').reverse().join('/')],
    ['Học kỳ',r=>period(r.schoolYear,r.term)], ['Loại', r => types[r.type]],
    ['Cách nhập', r => r.mode === 'overwrite' ? 'Ghi đè' : 'Bổ sung'],
    ['Thêm', r => r.summary.added], ['Ghi đè', r => r.summary.overwritten],
    ['Bỏ qua', r => r.summary.kept],
  ]
  return <section className="panel">
    <div className="filters">
      <label>Ngày tải lên<input type="date" name="uploadedDate" onChange={filter}/></label>
      <label>Học kỳ<select onChange={e=>{
        const [schoolYear,term='']=e.target.value.split('/')
        setFilters({...filters,schoolYear,term,page:1})
      }}><PeriodOptions periods={options.periods} empty="Tất cả"/></select></label>
      <label>Loại<select name="type" onChange={filter}>
        <option value="">Tất cả</option>{Object.entries(types).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
    </div>
    {(error || loadError) && <p role="alert">{error || loadError}</p>}
    {loading ? <p>Đang tải…</p> : <DataTable columns={columns} rows={data?.items}/>}
    <div className="pager">
      <button disabled={filters.page === 1} onClick={() => setFilters({...filters,page:filters.page-1})}>Trước</button>
      {filters.page}
      <button disabled={!data?.hasMore} onClick={() => setFilters({...filters,page:filters.page+1})}>Sau</button>
    </div>
  </section>
}
