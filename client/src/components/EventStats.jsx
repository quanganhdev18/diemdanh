import './EventStats.css'

const colors={planned:'#4774dc',ongoing:'#dd8a16',completed:'#0c9680',cancelled:'#d75469'}

export default function EventStats({events,states}){
  const total=events.length
  if(!total)return null
  const counts=new Map()
  for(const {state} of events){
    const key=state||'planned'
    counts.set(key,(counts.get(key)||0)+1)
  }
  let offset=0
  const segments=Object.entries(states).map(([key,label])=>{
    const count=counts.get(key)||0
    const share=count*100/total
    const segment={key,label,count,share,offset}
    offset+=share
    return segment
  })
  return <section className="panel event-stats" aria-label="Tiến độ tổ chức">
    <h2>Tiến độ tổ chức</h2>
    <div className="event-stats-body">
      <div className="event-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true" fill="none" strokeWidth="13">
          <circle cx="60" cy="60" r="50" stroke="#edf2f8"/>
          {segments.filter(s=>s.count).map(({key,share,offset})=>{
            const gap=share===100?0:Math.min(0.8,share/5)
            return <circle key={key} cx="60" cy="60" r="50" pathLength="100"
              transform="rotate(-90 60 60)" stroke={colors[key]}
              strokeDasharray={[share-gap,100].join(' ')} strokeDashoffset={-offset-gap/2}/>
          })}
        </svg>
        <div><strong>{total}</strong> sự kiện</div>
      </div>
      <ul>{segments.map(({key,label,count,share})=>
        <li key={key} style={{'--tone':colors[key]}}>
          <span>{label}</span><b>{count}</b><small>{Math.round(share*10)/10}%</small>
          <div aria-hidden="true"><div style={{width:share+'%'}}/></div>
        </li>)}</ul>
    </div>
  </section>
}
