import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import {blockToday,dateError,activeBlock,selectedPeriod,periodId,matchesPeriod,allPeriods} from './src/period.js'

const dates={start:'2026-09-01',end:'2026-12-25',firstEnd:'2026-10-20',secondStart:'2026-11-02'}
const p={schoolYear:'2026-2027',term:'Fall',start:dates.start,end:dates.end,
  block1:{start:dates.start,end:dates.firstEnd},block2:{start:dates.secondStart,end:dates.end}}

test('Hiện Block theo cả hai ngày biên và khoảng nghỉ',()=>{
  assert.equal(blockToday(p,dates.start),'Block 1')
  assert.equal(blockToday(p,dates.firstEnd),'Block 1')
  assert.equal(blockToday(p,'2026-10-21'),'Nghỉ giữa hai Block')
  assert.equal(blockToday(p,dates.secondStart),'Block 2')
  assert.equal(blockToday(p,dates.end),'Block 2')
  assert.equal(blockToday(p,'2026-12-26'),'')
  assert.equal(blockToday({...p,block1:undefined},dates.start),'')
  assert.equal(dateError(dates),'')
  assert.ok(dateError({...dates,firstEnd:dates.secondStart}))
  assert.ok(dateError({...dates,firstEnd:'2026-08-31'}))
  assert.ok(dateError({...dates,secondStart:'2026-12-26'}))
})

test('Màn hình học kỳ khóa hai ngày ngoài và hiển thị kỳ cũ chưa có Block',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Periods}=await vite.ssrLoadModule('/src/pages/Periods.jsx')
  const options={current:p,periods:[p,{term:'Spring',schoolYear:'2025-2026',start:'2026-01-01',end:'2026-04-30'}]}
  const html=renderToStaticMarkup(h(Workspace.Provider,{value:{options}},h(Periods)))
  assert.equal(html.match(/readOnly/gi).length,2)
  assert.ok(html.includes('01/09/2026 – 20/10/2026'))
  assert.ok(html.includes('02/11/2026 – 25/12/2026'))
  assert.match(html,/Chưa thiết lập/)
  assert.doesNotMatch(html,/checkbox|Dùng làm kỳ mặc định/)
})

test('Chỉ chọn kỳ có trong danh mục và không tự gán Block trong kỳ nghỉ',()=>{
  const old={schoolYear:'2025-2026',term:'Summer'}
  const options={current:p,periods:[old,p]}
  assert.equal(selectedPeriod(options,'2026-2027/Spring'),p)
  assert.equal(selectedPeriod(options,'2025-2026/Summer'),old)
  assert.equal(selectedPeriod({periods:[]},''),undefined)
  assert.equal(selectedPeriod({periods:[p]},''),undefined)
  assert.equal(activeBlock(p,'2026-09-01'),'1')
  assert.equal(activeBlock(p,'2026-10-25'),'')
  assert.equal(activeBlock(p,'2026-12-25'),'2')
  assert.equal(activeBlock(old),'')
})

test('Có thể quay về tất cả sau khi chọn kỳ, không áp dụng cho biểu mẫu nhập',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:PeriodOptions}=await vite.ssrLoadModule('/src/components/PeriodOptions.jsx')
  const periods=[p,{schoolYear:'2026-2027',term:'Spring'}]
  const render=(value,allowAll)=>renderToStaticMarkup(h('select',{defaultValue:value},h(PeriodOptions,{periods,allowAll})))
  const options={periods,current:p}
  for(const requested of [periodId(p),periodId(periods[1]),periodId(allPeriods)]){
    const selected=selectedPeriod(options,requested)
    assert.equal(periodId(selected),requested)
    assert.match(render(requested,true),/Tất cả học kỳ/)
    assert.equal(periods.filter(c=>matchesPeriod(c,selected.schoolYear,selected.term)).length,selected===allPeriods?2:1)
  }
  assert.equal(activeBlock(allPeriods,'2026-09-15'),'')
  assert.doesNotMatch(render(periodId(p),false),/Tất cả học kỳ/)
})
