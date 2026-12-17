import {useState} from 'react'
export default function LecturerPicker({items=[],initial=[],single=false}){
  const [search,setSearch]=useState('')
  const [ids,setIds]=useState(initial.filter(Boolean))
  const label=l=>[l.fullName,l.email||l.username].filter(Boolean).join(' · ')
  return <fieldset><legend>Giảng viên</legend>
    {ids.map(id=><div key={id}><input type="hidden" name={single?'lecturer':'lecturers'} value={id}/>
      <button type="button" onClick={()=>setIds(ids.filter(k=>k!==id))}>{label(items.find(l=>l._id===id)||{})||'Đã chọn'} ×</button></div>)}
    <input type="search" aria-label="Tìm giảng viên" placeholder="Tìm theo tên hoặc email" value={search} onChange={e=>setSearch(e.target.value)}/>
    <div className="actions">{items.filter(l=>!ids.includes(l._id)&&label(l).toLowerCase().includes(search.trim().toLowerCase())).slice(0,8).map(l=>
      <button key={l._id} type="button" onClick={()=>{setIds(single?[l._id]:[...ids,l._id]);setSearch('')}}>＋ {label(l)}</button>)}</div>
  </fieldset>
}
