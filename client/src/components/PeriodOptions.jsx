import {period,periodId,hasDates} from '../period'

export default function PeriodOptions({periods=[],scheduledOnly=false,existing='',empty}){
  return <>
    {empty && <option value="">{empty}</option>}
    {periods.map(p=>{
      const id=periodId(p)
      return <option key={id} value={id} disabled={scheduledOnly&&!hasDates(p)&&existing!==id}>
        {period(p.schoolYear,p.term)}{!hasDates(p)&&' · Chưa thiết lập'}
      </option>
    })}
  </>
}
