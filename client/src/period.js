export const allPeriods={schoolYear:'all',term:'all'}
export const matchesPeriod=(item,year,term)=>year==='all'&&term==='all'||(item.schoolYear===year&&item.term===term)
export const terms = ['Spring','Summer','Fall']
export const period = (year,term) => year==='all'?'Tất cả học kỳ':year ? term+' '+year.split('-')[term==='Fall'?0:1] : term
export const rangeYear = (year,term) => {
  const start = Number(year) - (term==='Fall'?0:1)
  return start+'-'+(start+1)
}

export const vietnamDate=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10)
const formatDate=s=>s.split('-').reverse().join('/')
export const dateRange=range=>range?.start&&range?.end
  ? formatDate(range.start)+' – '+formatDate(range.end) : 'Chưa thiết lập'

export function blockToday(p,today=vietnamDate()){
  if(!p?.block1 || !p.block2 || today<p.start || today>p.end)return ''
  if(today<=p.block1.end)return 'Block 1'
  if(today>=p.block2.start)return 'Block 2'
  return 'Nghỉ giữa hai Block'
}

export function dateError({start,end,firstEnd,secondStart}){
  if(start && end && start>=end)return 'Ngày kết thúc học kỳ phải sau ngày bắt đầu.'
  if(firstEnd && ((start && firstEnd<start)||(end && firstEnd>=end)))return 'Block 1 phải nằm trong học kỳ và kết thúc trước ngày cuối kỳ.'
  if(secondStart && ((end && secondStart>end)||(start && secondStart<=start)))return 'Block 2 phải nằm trong học kỳ và bắt đầu sau ngày đầu kỳ.'
  if(firstEnd && secondStart && firstEnd>=secondStart)return 'Block 2 phải bắt đầu sau ngày kết thúc Block 1.'
  return ''
}

export const periodId=p=>p?.schoolYear && p.term ? p.schoolYear+'/'+p.term : ''
export const hasDates=p=>Boolean(p?.start&&p?.end)
export function activeBlock(p,today=vietnamDate()){
  const label=blockToday(p,today)
  return label==='Block 1'?'1':label==='Block 2'?'2':''
}
export function selectedPeriod(options,requested){
  if(requested===periodId(allPeriods))return allPeriods
  const list=options?.periods??[]
  return list.find(p=>periodId(p)===requested)??options?.current
}
