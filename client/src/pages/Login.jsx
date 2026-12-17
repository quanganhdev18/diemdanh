import { useState } from 'react'
import { api } from '../api/http'
export default function Login({ change, onUser, logout }) {
  const [error, setError] = useState('')
  const [show,setShow]=useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    if (change && fields.newPassword !== fields.confirm) return setError('Mật khẩu xác nhận chưa khớp')
    setBusy(true)
    setError('')
    try { onUser(await api(change ? '/auth/change-password' : '/auth/login', { method:'POST', body:fields })) }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <main className="auth-screen"><section className="auth-card">
    <div className="brand-line"><span className="brand-symbol" aria-hidden="true">▤</span><strong>FPT Polytechnic<br/>Thanh Hóa</strong></div>
    <h1>{change ? 'Đổi mật khẩu lần đầu' : 'Đăng nhập'}</h1>
    <form onSubmit={submit}>{!change && <label>Tài khoản hoặc email giảng viên<input name="username" autoCapitalize="none" spellCheck={false} autoComplete="username" required autoFocus/></label>}
    <label>{change ? 'Mật khẩu hiện tại' : 'Mật khẩu'}<input name={change ? 'currentPassword':'password'} type={show?'text':'password'} autoComplete="current-password" required/></label>
    {change && <><label>Mật khẩu mới<input type={show?'text':'password'} name="newPassword" autoComplete="new-password" required minLength="8"/></label>
    <label>Xác nhận mật khẩu mới<input type={show?'text':'password'} name="confirm" autoComplete="new-password" required/></label></>}
    <button type="button" aria-pressed={show} onClick={()=>setShow(!show)}>{show?'Ẩn':'Hiện'} mật khẩu</button>
    {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Đang xử lý…' : change ? 'Lưu mật khẩu' : 'Đăng nhập'}</button></form>
    {change && <button onClick={logout}>Đăng xuất</button>}</section></main>
}
