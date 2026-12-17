import {period,periodId,hasDates,allPeriods} from '../period'

export default function PeriodOptions({periods=[],scheduledOnly=false,existing='',empty,allowAll=false}){
  return <>
    {empty && <option value="">{empty}</option>}
    {allowAll&&<option value={periodId(allPeriods)}>Tất cả học kỳ</option>}
    {periods.map(p=>{
      const id=periodId(p)
      return <option key={id} value={id} disabled={scheduledOnly&&!hasDates(p)&&existing!==id}>
        {period(p.schoolYear,p.term)}{!hasDates(p)&&' · Chưa thiết lập'}
      </option>
    })}
  </>
}
