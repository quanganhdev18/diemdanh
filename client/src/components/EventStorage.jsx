const gb=1024**3
export default function EventStorage({bytes,level}){
  const used=bytes/gb
  const label=bytes>0&&used<0.01?'< 0,01':used.toLocaleString('vi-VN',{maximumFractionDigits:2})
  return <section className={'panel zip-storage '+level}>
    <div><strong>Dung lượng ZIP sự kiện</strong><span>{label} / 20 GB</span></div>
    <progress aria-label="Dung lượng ZIP sự kiện" aria-valuetext={label+' GB trên 20 GB'} max="20" value={Math.min(used,20)}/>
    {level!=='normal'&&<strong role="status">Bộ nhớ sắp đầy</strong>}
  </section>
}
