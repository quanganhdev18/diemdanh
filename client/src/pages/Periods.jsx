import {useState} from 'react'
import {useWorkspace} from '../context/AuthContext'
import {api} from '../api/http'
import {terms,rangeYear,period} from '../period'
import DataTable from '../components/ui/DataTable'

export default function Periods(){
  const {options,refresh,setYear,setTerm}=useWorkspace()
  const [edit,setEdit]=useState({})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function save(e){
    e.preventDefault()
    const {term,year,start,end,current}=Object.fromEntries(new FormData(e.currentTarget))
    const schoolYear=rangeYear(year,term)
    setBusy(true);setError('')
    try{
      await api('/periods',{method:'PUT',body:{term,schoolYear,start,end,current:!!current}})
      if(current){setYear(schoolYear);setTerm(term)}
      refresh();setEdit({})
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const label=p=>period(p.schoolYear,p.term)
  return <section className="panel"><h1>Lịch học kỳ</h1>
    <form key={label(edit)||'new'} className="filters" onSubmit={save}>
      <label>Học kỳ<select name="term" defaultValue={edit.term}>{terms.map(t=><option key={t}>{t}</option>)}</select></label>
      <label>Năm<input type="number" name="year" min="1901" max="9998" required defaultValue={label(edit)?.split(' ')[1]||new Date().getFullYear()}/></label>
      <label>Bắt đầu<input type="date" name="start" required defaultValue={edit.start}/></label>
      <label>Kết thúc<input type="date" name="end" required defaultValue={edit.end}/></label>
      <label className="switch"><input type="checkbox" name="current" defaultChecked={edit.current}/>Đặt làm kỳ hiện tại</label>
      <button disabled={busy} className="primary">Lưu học kỳ</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    <DataTable rows={options.periods} columns={[[ 'Học kỳ',label],['Từ ngày','start'],['Đến ngày','end'],
      ['Kỳ hiện tại',r=>options.current&&label(options.current)===label(r)?'Có':'—'],['Thao tác',r=><button onClick={()=>setEdit(r)}>Sửa</button>]]}/>
  </section>
}
