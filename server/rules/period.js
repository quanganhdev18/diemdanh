export const terms = ['Spring','Summer','Fall']
export function periodYear(year,term) {
  return Number(year.split('-')[term==='Fall'?0:1])
}
export function periodKey(year,term) {
  return periodYear(year,term)*3 + terms.indexOf(term)
}
export const periodLabel = (year,term) => term+' '+periodYear(year,term)
