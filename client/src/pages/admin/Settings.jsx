import { useState } from 'react'
import { api, useLoad } from '../../api/http'
import { useWorkspace } from '../../context/AuthContext'
export default function Settings() {
  const {version,refresh} = useWorkspace()
  const settings = useLoad('/settings',version)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function change() {
    setBusy(true);setError('')
    try {await api('/settings',{method:'PATCH',body:{forcePasswordChange:!settings.data.forcePasswordChange}});refresh()}
    catch(err){setError(err.message)} finally{setBusy(false)}
  }
  return <><h1>Cài đặt hệ thống</h1><section className="panel"><h2>Tài khoản và đăng nhập</h2>
  {(settings.error || error) && <p role="alert">{settings.error || error}</p>}{settings.loading ? <p>Đang tải…</p> : settings.data &&
  <label className="switch"><input type="checkbox" checked={settings.data.forcePasswordChange} disabled={busy} onChange={change}/>Bắt buộc đổi mật khẩu lần đầu</label>}</section></>
}
