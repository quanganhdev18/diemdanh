import {useState} from 'react'

export default function PasswordInput(props){
  const [visible,setVisible]=useState(false)
  const label=visible?'Ẩn mật khẩu':'Hiện mật khẩu'
  return <span className="password-field">
    <input {...props} type={visible?'text':'password'}/>
    <button type="button" title={label} aria-label={label} aria-pressed={visible}
      onClick={()=>setVisible(v=>!v)}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
        {visible&&<path d="M3 3L21 21"/>}
      </svg>
    </button>
  </span>
}
