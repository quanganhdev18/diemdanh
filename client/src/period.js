export const terms = ['Spring','Summer','Fall']
export const period = (year,term) => year ? term+' '+year.split('-')[term==='Fall'?0:1] : term
export const rangeYear = (year,term) => {
  const start = Number(year) - (term==='Fall'?0:1)
  return start+'-'+(start+1)
}
