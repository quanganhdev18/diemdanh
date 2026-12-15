import { useState } from 'react'
import { api, useLoad } from '../api/http'
import Modal from './ui/Modal'
import './EventGallery.css'

export default function EventGallery({ user={}, event, version, refresh }) {
  const [open,setOpen] = useState(false)
  const [selected,setSelected] = useState('all')
  const [dialog,setDialog] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const base = '/events/'+event._id
  const list = useLoad(open ? base+'/gallery' : null,version,{keepPrevious:true})
  const lecturer = user.role==='lecturer'
  const state = event.planState || 'draft'
  const editable=!['completed','cancelled'].includes(event.state)
  const actions={submit:'Gửi duyệt',approve:'Duyệt',return:'Trả lại',revise:'Gửi duyệt lại',reassign:'Đổi người phụ trách'}
  const labels = {draft:'Chưa gửi',pending:'Chờ duyệt',approved:'Đã duyệt',returned:'Trả lại'}
  const {folders=[],photos=[],archives=[]} = list.data ?? {}
  const folder = folders.find(f=>f._id===selected)
  const current = folder?._id ?? (selected==='none' ? 'none' : 'all')
  const visible = current==='all' ? photos : photos.filter(p=>(p.folder || 'none')===current)
  const photo = dialog?.photo
  const src = p => '/api'+base+'/photos/'+p._id+'?v='+encodeURIComponent(p.updatedAt)
  function show(action,title,item) {
    setMessage('')
    setError('')
    setDialog({ action,title,photo:item,folder })
  }
  async function send(path,method,body,success) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api(base+path,{method,body})
      if (path==='/folders') setSelected(result._id)
      if (method==='DELETE' && path.startsWith('/folders/')) setSelected('all')
      if (path==='/photos') setSelected(body.get('folder') || 'none')
      if (dialog?.action==='edit') setSelected(body.folder || 'none')
      setDialog(null)
      setMessage(success)
      refresh()
    } catch (err) {
      setError(err.message)
      if (method==='DELETE') refresh()
    } finally {
      setBusy(false)
    }
  }
  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const fields = Object.fromEntries(form)
    const files = [...form.getAll('photos'),...form.getAll('photo')]
    if (files.length>10) return setError('Chọn tối đa 10 ảnh mỗi lần.')
    if (files.some(f=>f.size>5*1024*1024)) return setError('Mỗi ảnh tối đa 5 MB.')
    switch (dialog.action) {
      case 'create': return send('/folders','POST',fields,'Đã tạo thư mục.')
      case 'rename': return send('/folders/'+dialog.folder._id,'PATCH',fields,'Đã đổi tên thư mục.')
      case 'upload': return send('/photos','POST',form,'Đã tải lên '+files.length+' ảnh.')
      case 'edit': return send('/photos/'+photo._id,'PATCH',fields,'Đã cập nhật ảnh.')
      case 'replace': return send('/photos/'+photo._id,'PUT',form,'Đã thay ảnh.')
      case 'cover': return send('/photo','PUT',form,'Đã cập nhật ảnh bìa.')
    }
  }
  const action = dialog?.action
  const chooseFolder = ['edit','upload'].includes(action)
  const multiple = action==='upload'
  const fileInput = multiple || action==='replace' || action==='cover'
  const cover = '/api'+base+'/photo?v='+encodeURIComponent(event.photoUpdatedAt)
  return <div className="gallery">
    <p>Kế hoạch · <strong>{labels[state]}</strong></p>
    {event.log?.length>0&&<details open={state==='returned'}><summary>Lịch sử kế hoạch</summary>
      {[...event.log].reverse().map(entry=><p key={entry._id}>{new Date(entry.at).toLocaleString('vi-VN')} · {entry.by} · {actions[entry.action]} {labels[entry.reason]||entry.reason}
        {entry.file&&<> · <a href={'/api'+base+'/archives/'+entry.file}>Tải phiên bản</a></>}</p>)}
    </details>}
    {event.photoUpdatedAt && <div className="gallery-cover">
      <a href={cover} target="_blank" rel="noreferrer"><img src={cover} alt={'Ảnh bìa '+event.name}/></a>
      <div className="actions">
        <button disabled={busy} onClick={()=>show('cover','Thay ảnh bìa')}>Thay ảnh bìa</button>
        <button className="remove" disabled={busy} onClick={()=>window.confirm('Xóa ảnh bìa của '+event.name+'?') && send('/photo','DELETE',null,'Đã xóa ảnh bìa.')}>Xóa ảnh bìa</button>
      </div>
    </div>}
    <div className="actions">
      <button aria-expanded={open} onClick={()=>{setOpen(!open);setMessage('');setError('')}}>{open?'Thu gọn':'Thư viện sự kiện'}{open && list.data ? ' · '+photos.length+' ảnh' : ''}</button>
      {!event.photoUpdatedAt && <button disabled={busy} onClick={()=>show('cover','Thêm ảnh bìa')}>Thêm ảnh bìa</button>}
      {open && list.data && <>
        <button disabled={busy} onClick={()=>show('create','Tạo thư mục')}>＋ Thư mục</button>
        <button className="primary" disabled={busy} onClick={()=>show('upload','Tải ảnh lên')}>↑ Tải ảnh lên</button>
      </>}
    </div>
    {message && <p role="status">{message}</p>}
    {!dialog && error && <p role="alert">{error}</p>}
    {open && <div className="gallery-body">
      {list.loading && <p>Đang tải thư viện…</p>}
      {list.error && <p role="alert">{list.error} <button onClick={refresh}>Thử lại</button></p>}
      {list.data && <>
        <div className="tabs">
          <button aria-pressed={current==='all'} onClick={()=>setSelected('all')}>Tất cả ({photos.length+archives.length})</button>
          <button aria-pressed={current==='none'} onClick={()=>setSelected('none')}>Chưa phân loại ({photos.filter(p=>!p.folder).length})</button>
          {folders.map(f=><button key={f._id} aria-pressed={current===f._id} onClick={()=>setSelected(f._id)}>
            {f.name} ({[...photos,...archives].filter(p=>p.folder===f._id).length})
          </button>)}
        </div>
        {folder && <form className="actions" key={current} onSubmit={e=>{
          e.preventDefault()
          send('/archives','POST',new FormData(e.currentTarget),'Đã tải ZIP lên.')
        }}>
          <input type="hidden" name="folder" value={current}/>
          <label>Tệp ZIP · tối đa 10 MB<input type="file" name="archive" required accept=".zip"/></label>
          <button disabled={busy}>Tải ZIP lên</button>
        </form>}
        {!folder && <p>Chọn thư mục để tải ZIP lên.</p>}
        {archives.filter(f=>current==='all'||f.folder===current).map(f=><div className="actions" key={f._id}>
          <a href={'/api'+base+'/archives/'+f._id}>{f.name}</a>
          {f._id===event.planFile && <strong>Kế hoạch · {labels[state]}</strong>}
          {(!lecturer||f.author===user._id)&&event.planFile!==f._id&&!event.log?.some(l=>l.file===f._id)&&
            <button disabled={busy} onClick={()=>window.confirm('Xóa ZIP chưa gửi duyệt?')&&send('/archives/'+f._id,'DELETE',null,'Đã xóa ZIP.')}>Xóa ZIP</button>}
          {editable&&lecturer&&event.lecturer===user._id&&f.author===user._id&&state==='approved'&&event.planFile!==f._id&&
            <button disabled={busy} onClick={()=>send('/plan','POST',{action:'revise',fileId:f._id},'Đã gửi duyệt lại.')}>Gửi duyệt lại</button>}
          {editable && lecturer && event.lecturer===user._id && f.author===user._id && ['draft','returned'].includes(state) &&
            <button disabled={busy} onClick={()=>send('/plan','POST',{action:'submit',fileId:f._id},'Đã gửi kế hoạch.')}>Gửi duyệt</button>}
          {editable && user.role==='department_head' && state==='pending' && f._id===event.planFile && <>
            <button disabled={busy} onClick={()=>send('/plan','POST',{action:'approve',fileId:f._id},'Đã duyệt.')}>Duyệt</button>
            <button disabled={busy} onClick={()=>{const reason=window.prompt('Lý do trả lại kế hoạch');if(reason!==null)send('/plan','POST',{action:'return',fileId:f._id,reason},'Đã trả lại.')}}>Trả lại</button>
          </>}
        </div>)}
        {folder && <div className="actions">
          <button disabled={busy} onClick={()=>show('rename','Đổi tên thư mục')}>Đổi tên thư mục</button>
          <button className="remove" disabled={busy || archives.some(f=>f.folder===current)} onClick={()=>{
            if (window.confirm('Xóa vĩnh viễn thư mục “'+folder.name+'” và toàn bộ '+visible.length+' ảnh bên trong?')) {
              send('/folders/'+folder._id+'?count='+visible.length,'DELETE',null,'Đã xóa thư mục.')
            }
          }}>Xóa thư mục</button>
        </div>}
        {!visible.length && <p className="empty">Chưa có ảnh. Chọn “Tải ảnh lên” để thêm ảnh.</p>}
        <div className="photo-grid">{visible.map(p=><article key={p._id}>
          <button className="preview" onClick={()=>show('view',p.name,p)}><img loading="lazy" src={src(p)} alt={p.name}/></button>
          <strong>{p.name}</strong>
          <div className="actions">
            <button disabled={busy} onClick={()=>show('edit','Sửa thông tin ảnh',p)}>Sửa</button>
            <button disabled={busy} onClick={()=>show('replace','Thay ảnh',p)}>Thay ảnh</button>
            <button className="remove" disabled={busy} onClick={()=>window.confirm('Xóa vĩnh viễn ảnh “'+p.name+'”?') && send('/photos/'+p._id,'DELETE',null,'Đã xóa ảnh.')}>Xóa</button>
          </div>
        </article>)}</div>
      </>}
    </div>}
    {dialog && <Modal title={dialog.title} close={()=>{if(!busy){setDialog(null);setError('')}}}>
      {action==='view' ? <a href={src(photo)} target="_blank" rel="noreferrer"><img src={src(photo)} alt={photo.name}/></a> :
      <form onSubmit={submit}>
        {['create','rename','edit'].includes(action) && <label>{photo?'Tên ảnh':'Tên thư mục'}
          <input required maxLength={120} name="name" defaultValue={photo?.name || (action==='rename'?dialog.folder.name:'')}/>
        </label>}
        {chooseFolder && <label>Thư mục<select name="folder" defaultValue={photo ? photo.folder || '' : dialog.folder?._id || ''}>
          <option value="">Chưa phân loại</option>
          {folders.map(f=><option key={f._id} value={f._id}>{f.name}</option>)}
        </select></label>}
        {fileInput && <label>{multiple?'Chọn tối đa 10 ảnh':'Chọn ảnh'} · PNG hoặc JPEG, tối đa 5 MB mỗi ảnh
          <input type="file" name={multiple?'photos':'photo'} accept="image/png,image/jpeg" multiple={multiple} required/>
        </label>}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">{busy?'Đang lưu…':multiple?'Tải lên':'Lưu'}</button>
      </form>}
    </Modal>}
  </div>
}
