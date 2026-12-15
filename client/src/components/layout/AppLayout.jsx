import { blockToday, dateRange, period, terms, vietnamDate } from '../../period'
import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Workspace, roles } from '../../context/AuthContext'
import { query, useLoad } from '../../api/http'
import Periods from '../../pages/Periods'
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
  ['/periods','Học kỳ','▦'],['/import','Import dữ liệu','⇧'],['/notifications','Thông báo','♧'],
  ['/events','Sự kiện','▣'],['/departments','Ngành','▤'],['/accounts','Tài khoản','◎'],['/permissions','Phân quyền','⊞'],['/settings','Cài đặt','⚙']]
export default function AppLayout({ user, logout }) {
  const head=user.role==='department_head'
  const lecturer=user.role==='lecturer'
  const limited=head || lecturer
  const [collapsed, setCollapsed] = useState(false)
  const [version, setVersion] = useState(0)
  const [year, setYear] = useState('')
  const [term, setTerm] = useState('')
  const today=vietnamDate()
  const options = useLoad('/options', version+':'+today, { keepPrevious: true })
  const { pathname } = useLocation()
  const schoolYear = year || options.data?.current?.schoolYear || options.data?.years[0] || ''
  const semester = term || options.data?.current?.term || options.data?.classes.find(c => c.schoolYear === schoolYear)?.term || 'Spring'
  const showSemester=['/', '/warnings','/catalog','/notifications'].includes(pathname)||pathname.startsWith('/students/')
  const schedule=options.data?.periods?.find(p=>p.schoolYear===schoolYear && p.term===semester)
  const block=blockToday(schedule,today)
  const range=block==='Block 1'?schedule.block1:block==='Block 2'?schedule.block2:null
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
  const visible = limited ? [
    ['/events','Sự kiện','▣'],['/warnings','Cảnh báo','△'],['/catalog','Sinh viên','▤'],['/notifications','Thông báo','◉'],
  ] : links.filter(([path]) => (path !== '/import' || canWrite) &&
    (!['/accounts','/settings','/permissions'].includes(path) || admin))
  const title = visible.find(([path]) => path === pathname)?.[1] ?? 'Chi tiết'
  const unread = notices.data?.filter(n => !n.readAt).length
  const value = { priority, dropouts, check, user, canWrite, options: options.data, schoolYear, term:semester, setYear, setTerm,
    version, refresh: () => setVersion(n => n + 1) }
  return <Workspace.Provider value={value}><div className={'workspace' + (collapsed ? ' collapsed':'')}>
    <aside><div className="brand-line"><span className="brand-symbol">▤</span><strong>FPT Polytechnic<small>Thanh Hóa</small></strong></div>
    <nav>{visible.map(([path,label,icon]) => <NavLink end={path === '/'} to={path} key={path} title={label}><i aria-hidden="true">{icon}</i><span>{label}</span></NavLink>)}</nav>
    <div className="identity"><b>{user.fullName || user.username}</b><small>{roles[user.role]}</small><button onClick={logout} title="Đăng xuất">Đăng xuất</button></div></aside>
    <div className="body"><header className="topbar"><button aria-label="Thu gọn hoặc mở menu" onClick={()=>setCollapsed(!collapsed)}>☰</button><b>{title}</b>
    <div className="semester">{showSemester && <select aria-label="Học kỳ" value={schoolYear+'/'+semester} onChange={e=>{
      const [y,t]=e.target.value.split('/')
      setYear(y);setTerm(t)
    }}>
    {options.data?.years.flatMap(y=>terms.map(t=><option key={y+t} value={y+'/'+t}>{period(y,t)}</option>))}
    </select>}
    {showSemester&&block&&<span className="period-current"><b>{block}</b>{range&&<small>{dateRange(range)}</small>}</span>}
    <span role="status" className="priority-status">{dropouts.length > 0 &&
      <Link className="priority-link" to={limited?"/warnings?type=dropout":"/notifications"}>{dropouts.length} SV có cảnh báo bỏ học</Link>}</span>
    {<Link className={'bell'+(dropouts.length ? ' bell-priority' : '')} aria-label={'Thông báo, '+(unread || 0)+' chưa đọc, '+dropouts.length+' sinh viên có cảnh báo bỏ học'} to="/notifications"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4"/></svg>{unread > 0 && <sup>{unread}</sup>}</Link>}</div></header>
    <main className="content">{options.error ? <p role="alert">{options.error} <button onClick={value.refresh}>Thử lại</button></p> : !options.data ?
    <p>Đang tải…</p> : <Routes>{!limited && <Route path="/" element={<Reports key="dashboard"/>}/>}{<Route path="/warnings" element={<Reports key="warnings" warnings/>}/>}
    <Route path="/catalog" element={<Catalog/>}/><Route path="/students/:id" element={<Detail key="student"/>}/>
    <Route path="/classes/:id" element={<Detail key="class" course/>}/>
    {<Route path="/notifications" element={<Notifications notices={notices}/>}/>}
    <Route path="/events" element={<Assignments key="events"/>}/>
    {canWrite && <Route path="/periods" element={<Periods/>}/>}
    {canWrite && <Route path="/departments" element={<Assignments key="departments" departments/>}/>}
    {canWrite && <Route path="/import" element={<ImportPage/>}/>}
    {admin && <><Route path="/accounts" element={<Accounts/>}/><Route path="/permissions" element={<Permissions/>}/><Route path="/settings" element={<Settings/>}/></>}
    <Route path="*" element={<Navigate to={limited ? lecturer ? "/catalog" : "/events" : "/"} replace/>}/></Routes>}</main></div></div></Workspace.Provider>
}
