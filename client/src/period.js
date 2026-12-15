export const terms = ['Spring','Summer','Fall']
export const period = (year,term) => year ? term+' '+year.split('-')[term==='Fall'?0:1] : term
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
