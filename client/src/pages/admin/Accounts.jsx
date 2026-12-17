import { useState } from 'react'
import { roles, useWorkspace } from '../../context/AuthContext'
import { api, useLoad } from '../../api/http'
import DataTable from '../../components/ui/DataTable'
import Modal from '../../components/ui/Modal'
export default function Accounts() {
  const {version,refresh} = useWorkspace()
  const list = useLoad('/users',version)
  const [editor,setEditor]=useState(null)
  const [show,setShow]=useState(false)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [filter,setFilter] = useState('')
  async function send(path,method,body) {
    setBusy(true);setError('')
    try { await api(path,{method,body});setEditor(null);refresh() }
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  function open(kind,user={}) {setShow(false);setError('');setEditor({kind,user})}
  function save(e) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    const {kind,user} = editor
    if(body.role!=='lecturer'||!body.teacher)delete body.teacher
    send('/users'+(user._id?'/'+user._id:'')+(kind==='reset'?'/reset-password':''),kind==='edit'?'PATCH':'POST',body)
  }
  const columns = [['Tài khoản đăng nhập',r=>r.role==='lecturer'?(r.email||'Chưa có email'):r.username],['Email','email'],['Họ tên','fullName'],['Vai trò',r=>roles[r.role]],['Trạng thái',r=>r.isLocked?'Đã khóa':'Đang hoạt động'],
    ['Thao tác',r=><div className="actions"><button onClick={()=>open('edit',r)}>Sửa</button><button onClick={()=>open('reset',r)}>Đặt lại mật khẩu</button>
      <button disabled={busy} onClick={()=>{if(window.confirm((r.isLocked?'Mở khóa ':'Khóa ')+r.username+'?')) send('/users/'+r._id,'PATCH',{isLocked:!r.isLocked})}}>{r.isLocked?'Mở khóa':'Khóa'}</button>
      <button disabled={busy} onClick={()=>{if(window.confirm('Xóa tài khoản '+r.username+'?'))send('/users/'+r._id,'DELETE')}}>Xóa</button></div>]]
  return <><div className="page-head"><h1>Quản lý tài khoản</h1><button className="primary" onClick={()=>open('create')}>＋ Thêm tài khoản</button></div>
    <section className="panel"><input type="search" aria-label="Tìm tài khoản" placeholder="Tìm tài khoản" value={filter} onChange={e=>setFilter(e.target.value)}/>
    {(list.error || (!editor && error)) && <p role="alert">{list.error || error}</p>}{list.loading ? <p>Đang tải…</p> : <DataTable rows={list.data?.filter(r=>(r.username+' '+(r.email||'')+' '+(r.fullName||'')).toLowerCase().includes(filter.toLowerCase()))} columns={columns}/>}</section>
    {editor && <Modal title={{create:'Thêm tài khoản',edit:'Sửa tài khoản',reset:'Đặt lại mật khẩu'}[editor.kind]} close={()=>setEditor(null)}><form onSubmit={save}>
    {editor.kind!=='reset' && <>
    {editor.user.role!=='lecturer' && <label>Tài khoản<input name="username" required defaultValue={editor.user.username}/></label>}
    <label>{editor.user.role==='lecturer'?'Email đăng nhập':'Email'}<input type="email" name="email" defaultValue={editor.user.email} required={editor.user.role==='lecturer'}/></label>
    {editor.user.role==='lecturer' && <small>Dùng email @fpt.edu.vn hoặc @fe.edu.vn. Đổi email sẽ đăng xuất các phiên hiện tại.</small>}
    <label>Họ tên<input name="fullName" defaultValue={editor.user.fullName}/></label>
    <label>Vai trò<select required name="role" defaultValue={editor.user.role || ''}><option value="">Chọn vai trò</option>{Object.entries(roles).filter(([v])=>v!=='lecturer'||editor.user.role==='lecturer').map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    </>}
    {editor.kind!=='edit' && <label>Mật khẩu tạm<input required minLength="8" type={show?'text':'password'} autoComplete="new-password" name="password"/><button type="button" onClick={()=>setShow(!show)}>{show?'Ẩn':'Hiện'} mật khẩu</button></label>}
    {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu</button></form></Modal>}</>
}
