import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Workspace, roles } from '../../context/AuthContext'
import { query, useLoad } from '../../api/http'
import Reports from '../../pages/Dashboard'
import Catalog from '../../pages/Catalog'
import ImportPage from '../../pages/Import'
import Assignments from '../../pages/Assignments'
import Accounts from '../../pages/admin/Accounts'
import Settings from '../../pages/admin/Settings'
import Permissions from '../../pages/admin/Permissions'
import Detail from '../../pages/StudentDetail'
import Notifications from '../../pages/Notifications'
import { groupDropouts } from '../../dropout'

const links = [['/', 'Tổng quan','▦'],['/warnings','Cảnh báo','△'],['/catalog','Quản lý đào tạo','▤'],
  ['/import','Import dữ liệu','⇧'],['/notifications','Thông báo','♧'],
  ['/events','Sự kiện','▣'],['/departments','Bộ môn','▤'],['/accounts','Tài khoản','◎'],['/permissions','Phân quyền','⊞'],['/settings','Cài đặt','⚙']]
export default function AppLayout({ user, logout }) {
  if (user.role === 'department_head') {
    return <Workspace.Provider value={{user,canWrite:false}}>
      <header className="topbar event-header">
        <div className="brand-line"><span className="brand-symbol">▤</span><strong>FPT Polytechnic<small>Thanh Hóa</small></strong></div>
        <div className="event-user"><b>{user.fullName || user.username}</b><small>{roles[user.role]}</small></div>
        <button onClick={logout}>Đăng xuất</button>
      </header>
      <main className="content event-content">
        <Routes>
          <Route path="/events" element={<Assignments/>}/>
          <Route path="*" element={<Navigate to="/events" replace/>}/>
        </Routes>
      </main>
    </Workspace.Provider>
  }
  return <AcademicLayout user={user} logout={logout}/>
}

function AcademicLayout({ user, logout }) {
  const [collapsed, setCollapsed] = useState(false)
  const [version, setVersion] = useState(0)
  const [year, setYear] = useState('')
  const [term, setTerm] = useState('')
  const options = useLoad('/options', version, { keepPrevious: true })
  const { pathname } = useLocation()
  const schoolYear = year || options.data?.years[0] || ''
  const semester = term || options.data?.classes.find(c => c.schoolYear === schoolYear)?.term || 'Spring'
  const [check, setCheck] = useState(0)
  useEffect(() => {
    const refreshAlerts = () => { if (!document.hidden) setCheck(n => n+1) }
    window.addEventListener('focus', refreshAlerts)
    const timer = setInterval(refreshAlerts, 120000)
    return () => {
      window.removeEventListener('focus', refreshAlerts)
      clearInterval(timer)
    }
  }, [])
  const notices = useLoad('/notifications', version + ':' + check, {keepPrevious:true})
  const priority = useLoad(schoolYear ? '/warnings?' + query({schoolYear, term:semester, type:'dropout'}) : null,
    version + ':' + check, {keepPrevious:true})
  const dropouts = groupDropouts(priority.data)
  const canWrite = ['super_admin', 'training'].includes(user.role)
  const admin = user.role === 'super_admin'
  const visible = links.filter(([path]) => (path !== '/import' || canWrite) &&
    (!['/accounts','/settings','/permissions','/departments'].includes(path) || admin))
  const title = links.find(([path]) => path === pathname)?.[1] ?? 'Chi tiết'
  const unread = notices.data?.filter(n => !n.readAt).length
  const value = { priority, dropouts, check, user, canWrite, options: options.data, schoolYear, term:semester, setYear, setTerm,
    version, refresh: () => setVersion(n => n + 1) }
  return <Workspace.Provider value={value}><div className={'workspace' + (collapsed ? ' collapsed':'')}>
    <aside><div className="brand-line"><span className="brand-symbol">▤</span><strong>FPT Polytechnic<small>Thanh Hóa</small></strong></div>
    <nav>{visible.map(([path,label,icon]) => <NavLink end={path === '/'} to={path} key={path} title={label}><i aria-hidden="true">{icon}</i><span>{label}</span></NavLink>)}</nav>
    <div className="identity"><b>{user.fullName || user.username}</b><small>{roles[user.role]}</small><button onClick={logout} title="Đăng xuất">Đăng xuất</button></div></aside>
    <div className="body"><header className="topbar"><button aria-label="Thu gọn hoặc mở menu" onClick={()=>setCollapsed(!collapsed)}>☰</button><b>{title}</b>
    <div className="semester"><select aria-label="Năm học" value={schoolYear} onChange={e=>{setYear(e.target.value);setTerm('')}}>
    {[...new Set([schoolYear,...options.data?.years ?? []])].map(y=><option key={y} value={y}>{y || 'Năm học'}</option>)}</select>
    <select aria-label="Học kỳ" value={semester} onChange={e=>setTerm(e.target.value)}>{['Spring','Summer','Fall'].map(t=><option key={t}>{t}</option>)}</select>
    <span role="status" className="priority-status">{dropouts.length > 0 &&
      <Link className="priority-link" to="/notifications">{dropouts.length} SV có nguy cơ bỏ học</Link>}</span>
    <Link className={'bell'+(dropouts.length ? ' bell-priority' : '')} aria-label={'Thông báo, '+(unread || 0)+' chưa đọc, '+dropouts.length+' sinh viên có nguy cơ bỏ học'} to="/notifications"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4"/></svg>{unread > 0 && <sup>{unread}</sup>}</Link></div></header>
    <main className="content">{options.error ? <p role="alert">{options.error} <button onClick={value.refresh}>Thử lại</button></p> : !options.data ?
    <p>Đang tải…</p> : <Routes><Route path="/" element={<Reports key="dashboard"/>}/><Route path="/warnings" element={<Reports key="warnings" warnings/>}/>
    <Route path="/catalog" element={<Catalog/>}/><Route path="/students/:id" element={<Detail key="student"/>}/>
    <Route path="/classes/:id" element={<Detail key="class" course/>}/>
    <Route path="/notifications" element={<Notifications notices={notices}/>}/>
    <Route path="/events" element={<Assignments key="events"/>}/>
    {admin && <Route path="/departments" element={<Assignments key="departments" departments/>}/>}
    {canWrite && <Route path="/import" element={<ImportPage/>}/>}
    {admin && <><Route path="/accounts" element={<Accounts/>}/><Route path="/permissions" element={<Permissions/>}/><Route path="/settings" element={<Settings/>}/></>}
    <Route path="*" element={<Navigate to="/" replace/>}/></Routes>}</main></div></div></Workspace.Provider>
}
