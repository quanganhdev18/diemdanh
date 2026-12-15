import {useState} from 'react'
import {useWorkspace} from '../context/AuthContext'
import {api} from '../api/http'
import {terms,rangeYear,period,dateRange,blockToday,dateError,vietnamDate} from '../period'
import DataTable from '../components/ui/DataTable'
import './Periods.css'

const label=p=>period(p.schoolYear,p.term)
const initial=()=>({term:terms[0],year:vietnamDate().slice(0,4),start:'',end:'',firstEnd:'',secondStart:'',current:false})

export default function Periods(){
  const {options,refresh,setYear,setTerm}=useWorkspace()
  const [form,setForm]=useState(initial)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const {term,year,start,end,firstEnd,secondStart,current,editing}=form
  const invalid=dateError(form)
  function change(e){
    const {name,value,checked,type}=e.target
    setForm({...form,[name]:type==='checkbox'?checked:value})
    setError('')
  }
  function open(p){
    setError('')
    setForm(p?{term:p.term,year:label(p).split(' ')[1],start:p.start||'',end:p.end||'',current:!!p.current,
      firstEnd:p.block1?.end||'',secondStart:p.block2?.start||'',editing:true}:initial())
  }
  async function save(e){
    e.preventDefault()
    if(invalid||busy)return
    const schoolYear=rangeYear(year,term)
    setBusy(true)
    setError('')
    try{
      await api('/periods',{method:'PUT',body:{term,schoolYear,start,end,current,
        block1:{start,end:firstEnd},block2:{start:secondStart,end}}})
      setYear('');setTerm('')
      refresh()
      open()
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <section className="panel"><h1>Lịch học kỳ</h1>
    <form className="period-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <div className="filters">
          <label>Học kỳ<select name="term" disabled={editing} value={term} onChange={change}>{terms.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Năm<input type="number" name="year" min="1901" max="9998" readOnly={editing} required value={year} onChange={change}/></label>
          <label>Bắt đầu học kỳ<input type="date" name="start" required value={start} onChange={change}/></label>
          <label>Kết thúc học kỳ<input type="date" name="end" required value={end} min={start} onChange={change}/></label>
        </div>
        <div className="period-blocks">
          <fieldset><legend>Block 1</legend>
            <label>Bắt đầu Block 1<input type="date" readOnly value={start}/></label>
            <label>Kết thúc Block 1<input type="date" name="firstEnd" min={start} max={end} required value={firstEnd} onChange={change}/></label>
          </fieldset>
          <fieldset><legend>Block 2</legend>
            <label>Bắt đầu Block 2<input type="date" name="secondStart" min={start} max={end} required value={secondStart} onChange={change}/></label>
            <label>Kết thúc Block 2<input type="date" readOnly value={end}/></label>
          </fieldset>
        </div>
        <small>Ngày đầu Block 1 và ngày cuối Block 2 lấy theo học kỳ. Hai Block có thể cách nhau một khoảng nghỉ.</small>
        {(invalid||error)&&<p role="alert">{invalid||error}</p>}
        <div className="actions">
          <label className="switch"><input type="checkbox" name="current" checked={current} onChange={change}/>Dùng làm kỳ mặc định khi ngoài lịch</label>
          <button disabled={!!invalid} className="primary">{editing?'Lưu thay đổi':'Lưu học kỳ'}</button>
          {editing&&<button type="button" onClick={()=>open()}>Hủy</button>}
        </div>
      </fieldset>
    </form>
    <DataTable rows={options.periods} columns={[
      ['Học kỳ',p=><>{label(p)}{options.current&&label(options.current)===label(p)&&<div className="badge">Kỳ hiện tại</div>}</>],
      ['Thời gian học kỳ',dateRange],['Block 1',p=>dateRange(p.block1)],['Block 2',p=>dateRange(p.block2)],
      ['Hôm nay',p=>blockToday(p)||'—'],['Thao tác',p=><button disabled={busy} onClick={()=>open(p)}>Sửa</button>]]}/>
  </section>
}
