import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import {rangeYear,period} from './src/period.js'

test('Một ô tải Excel/CSV cho hai mẫu, hiển thị năm theo học kỳ',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:ImportPage}=await vite.ssrLoadModule('/src/pages/Import.jsx')
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const schoolYear='2026-2027'
  for(const [term,year] of [['Spring',2027],['Summer',2027],['Fall',2026]]){
    assert.equal(rangeYear(year,term),schoolYear)
    assert.equal(period(schoolYear,term),term+' '+year)
    const value={schoolYear,term,options:{classes:[],subjects:[],periods:[{schoolYear,term,start:'2026-01-01',end:'2026-12-31'}]}}
    const html=renderToStaticMarkup(h(Workspace.Provider,{value},h(ImportPage)))
    assert.equal(html.match(/type="file"/g)?.length,1)
    assert.match(html,/Tự nhận diện/)
    assert.ok(html.includes(term+' '+year))
    assert.equal(html.match(/2026-2027\//g)?.length,1)
    assert.match(html,/Block 1.*Block 2.*Mã môn.*Mã lớp/)
    assert.doesNotMatch(html,/Google Sheets|name="type"/)
  }
})
