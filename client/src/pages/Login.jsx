import { useEffect, useRef, useState } from 'react'
import { api, useLoad } from '../api/http'
export default function Login({ change, onUser, logout }) {
  const [error, setError] = useState('')
  const [show,setShow]=useState(false)
  const [busy, setBusy] = useState(false)
  const methods = useLoad(change ? null : '/auth/methods')
  const clientId = methods.data?.clientId
  const button = useRef(null)
  useEffect(() => {
    if (!clientId) return
    const container = button.current
    let active = true
    function render() {
      if (!active) return
      const google = window.google.accounts.id
      google.initialize({ client_id:clientId, callback:async ({credential}) => {
        if (!active) return
        setBusy(true)
        setError('')
        try {
          const user = await api('/auth/google', {method:'POST', body:{credential}})
          if (active) onUser(user)
        } catch (err) { if (active) setError(err.message) }
        finally { if (active) setBusy(false) }
      }})
      google.renderButton(container, {theme:'outline',size:'large',locale:'vi'})
    }
    const script = document.createElement('script')
    if (window.google?.accounts?.id) render()
    else {
      script.src = 'https://accounts.google.com/gsi/client'
      script.onload = render
      script.onerror = () => active && setError('Không tải được đăng nhập Google')
      document.head.append(script)
    }
    return () => { active = false; script.remove(); container.replaceChildren() }
  }, [clientId, onUser])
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
    {methods.loading && <p>Đang tải…</p>}
    {(error || methods.error) && <p role="alert">{error || methods.error}</p>}
    {clientId && <div ref={button} style={{marginBottom:16}}/>}
    {(change || methods.data?.password) && <form onSubmit={submit}>{!change && <label>Tài khoản hoặc email giảng viên<input name="username" autoCapitalize="none" spellCheck={false} autoComplete="username" required autoFocus/></label>}
    <label>{change ? 'Mật khẩu hiện tại' : 'Mật khẩu'}<input name={change ? 'currentPassword':'password'} type={show?'text':'password'} autoComplete="current-password" required/></label>
    {change && <><label>Mật khẩu mới<input type={show?'text':'password'} name="newPassword" autoComplete="new-password" required minLength="8"/></label>
    <label>Xác nhận mật khẩu mới<input type={show?'text':'password'} name="confirm" autoComplete="new-password" required/></label></>}
    <button type="button" aria-pressed={show} onClick={()=>setShow(!show)}>{show?'Ẩn':'Hiện'} mật khẩu</button>
    <button className="primary" disabled={busy}>{busy ? 'Đang xử lý…' : change ? 'Lưu mật khẩu' : 'Đăng nhập'}</button></form>}
    {change && <button onClick={logout}>Đăng xuất</button>}</section></main>
}
