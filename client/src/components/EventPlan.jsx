import {historyActor} from '../historyActor'
import {useState} from 'react'
import {api} from '../api/http'
const actions={delete:'Đã xóa sự kiện',submit:'Đã gửi',revise:'Gửi lại',approve:'Đã duyệt',return:'Trả lại',reassign:'Đổi phân công'}
export default function EventPlan({event,user,refresh}){
  const root='/events/'+event._id
  const [mode,setMode]=useState('zip')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=event.planState==='pending'
  const open=!event.deletedAt&&!['completed','cancelled'].includes(event.state)
  async function act(action,form){
    setBusy(true);setError('')
    try{
      let body={action}
      if(form){
        if(mode==='zip'){
          if(form.get('archive')?.size>100*1024*1024)throw Error('ZIP vượt quá 100 MB')
          form.set('folder',event.folders?.[0]?._id||'')
          body.fileId=(await api(root+'/archives',{method:'POST',body:form}))._id
        }else body.driveUrl=form.get('driveUrl')
      }else{
        body.fileId=event.planFile
        body.driveUrl=event.driveUrl
        if(action==='return'){
          body.reason=window.prompt('Lý do trả lại kế hoạch')
          if(!body.reason)return
        }
      }
      await api(root+'/plan',{method:'POST',body})
      refresh()
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const link=(file,url)=>file&&(event.deletedAt||event.cleanedFiles?.includes(file))?<span>Đã dọn ZIP</span>:file?<a href={'/api'+root+'/archives/'+file} download>Tải ZIP</a>:url?<a href={url} target="_blank" rel="noreferrer">Mở Google Drive ↗</a>:null
  return <div>
    {link(event.planFile,event.driveUrl)}
    {event.planState==='returned'&&<p role="alert">{event.log?.at(-1)?.reason}</p>}
    {open&&user.role==='lecturer'&&!pending&&<form className="filters" onSubmit={e=>{e.preventDefault();act(event.planState==='approved'?'revise':'submit',new FormData(e.currentTarget))}}>
      <label>Hình thức<select value={mode} onChange={e=>setMode(e.target.value)}><option value="zip">ZIP</option><option value="drive">Google Drive</option></select></label>
      {mode==='zip'?<label>Tệp ZIP · tối đa 100 MB<input required type="file" accept=".zip" name="archive"/></label>:<label>Liên kết đã chia sẻ cho trưởng bộ môn<input type="url" name="driveUrl" placeholder="https://drive.google.com/…" required/></label>}
      <button disabled={busy} className="primary">Gửi kế hoạch</button></form>}
    {open&&pending&&user.role==='department_head'&&<div className="actions"><button disabled={busy} className="primary" onClick={()=>act('approve')}>Duyệt</button><button disabled={busy} onClick={()=>act('return')}>Trả lại</button></div>}
    {error&&<p role="alert">{error}</p>}
    {event.log?.length>0&&<details><summary>Lịch sử kế hoạch</summary>{event.log.map((l,i)=><p key={i}>{new Date(l.at).toLocaleString('vi-VN')} · {historyActor(l)} · {actions[l.action]} · {l.reason} {link(l.file,l.driveUrl)}</p>)}</details>}
  </div>
}
