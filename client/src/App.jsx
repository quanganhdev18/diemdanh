import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { api } from './api/http'
import Login from './pages/Login'
import AppLayout from './components/layout/AppLayout'
import './App.css'
import './priority.css'

export default function App() {
  const [user,setUser] = useState(undefined)
  const [error,setError] = useState('')
  useEffect(() => {
    let live = true
    api('/auth/me').then(value => { if (live) setUser(value) }).catch(err => {
      if (live) { setUser(null); if (err.message !== 'Cần đăng nhập') setError(err.message) }
    })
    const ended = () => setUser(null)
    const change = () => setUser(u => u && ({...u,passwordChangeRequired:true}))
    window.addEventListener('session-ended',ended)
    window.addEventListener('password-required',change)
    return () => { live = false; window.removeEventListener('session-ended',ended); window.removeEventListener('password-required',change) }
  }, [])
  async function logout() {
    try { await api('/auth/logout',{method:'POST'}); setUser(null) }
    catch (err) { setError(err.message) }
  }
  return <BrowserRouter>{error && <p role="alert">{error} <button onClick={()=>setError('')}>Đóng</button></p>}
    {user === undefined ? <p className="empty">Đang tải…</p> : !user || user.passwordChangeRequired ?
    <Login key={user?._id ?? 'login'} change={Boolean(user)} onUser={setUser} logout={logout}/> :
    <AppLayout key={user._id} user={user} logout={logout}/>}</BrowserRouter>
}
