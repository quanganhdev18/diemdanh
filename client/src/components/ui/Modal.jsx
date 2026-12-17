import { useEffect, useRef } from 'react'
export default function Modal({ title, close, children, className }) {
  const ref = useRef(null)
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close() }, [])
  return <dialog className={className} ref={ref} onCancel={close} aria-label={title}><header><h2>{title}</h2>
    <button type="button" aria-label="Đóng" onClick={close}>×</button></header>{children}</dialog>
}
