import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'
import { groupDropouts, priorityFirst, orderNotices } from './src/dropout.js'

const student = {
  studentId:'a', studentCode:'PA00001', fullName:'Sinh viên A', groupCode:'IT12345',
  dropout:true, dropoutReason:'Trượt điểm danh 2 môn: WEB, JS',
}
const rows = [
  {...student,classId:'1',className:'WEB.01'},
  {...student,classId:'2',className:'JS.01'},
]

test('Một sinh viên trượt hai môn chỉ tính một lần và vẫn có đủ lớp', () => {
  const list = groupDropouts(rows)
  assert.equal(list.length,1)
  assert.equal(list[0].reasons.size,1)
  assert.equal(list[0].courses.size,2)
  assert.deepEqual(groupDropouts([]),[])
})

test('Ưu tiên bỏ học, giữ thứ tự trong từng nhóm và dữ liệu gốc', () => {
  const normal = {studentId:'b',dropout:false}
  const data = [normal,...rows]
  assert.deepEqual(priorityFirst(data),[...rows,normal])
  assert.equal(data[0],normal)
  const items = ['import_result','dropout_risk','fail_risk','dropout_risk'].map((type,id)=>({type,id}))
  assert.deepEqual(orderNotices(items).map(item=>item.id),[1,3,0,2])
})

test('Tổng quan và thông báo ưu tiên hồ sơ có cảnh báo, tự ẩn khi hết cảnh báo', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace} = await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Reports} = await vite.ssrLoadModule('/src/pages/Dashboard.jsx')
  const {default:Notifications} = await vite.ssrLoadModule('/src/pages/Notifications.jsx')
  function render(page,data,extra={},url='/') {
    const value = {schoolYear:'2026-2027',term:'Fall',priority:{data},dropouts:groupDropouts(data),
      options:{subjects:[],classes:[],majors:[],groups:[],...extra}}
    return renderToStaticMarkup(h(MemoryRouter,{initialEntries:[url]},h(Workspace.Provider,{value},page)))
  }
  const overview = render(h(Reports),rows)
  assert.match(overview,/1 sinh viên có cảnh báo bỏ học/)
  assert.ok(overview.indexOf('Sinh viên A') < overview.indexOf('Chuyên ngành'))
  const warning = render(h(Reports,{warnings:true}),rows)
  assert.match(warning,/href="\/students\/a"/)
  assert.match(warning,/href="\/classes\/2"/)
  assert.match(warning,/type=dropout/)
  assert.match(warning,/Ngành<select.*Chuyên ngành<select.*Block<select.*Mã môn<select.*Mã lớp<select/s)
  assert.match(warning,/Cảnh báo cấm thi/)
  assert.doesNotMatch(warning,/Nguy cơ|Lớp sinh viên<select/i)
  assert.match(render(h(Reports,{warnings:true}),[]),/type=risk/)
  const cross=render(h(Reports),[],{
    departments:[{_id:'d',name:'TKĐH',majors:['a']}],
    majors:[{_id:'a',name:'Đồ họa'},{_id:'b',name:'Phần mềm'}],
    subjects:[{_id:'s',code:'IT01',major:'b',majors:['a','b']}],
    classes:[1,2].map(block=>({_id:String(block),subject:'s',name:'IT01.0'+block,schoolYear:'2026-2027',term:'Fall',block}))
  },'/?departmentId=d&majorId=a&block=2&classId=1')
  assert.match(cross,/IT01.02/)
  assert.doesNotMatch(cross,/Phần mềm|IT01.01|classId=1/)
  const notices = h(Notifications,{notices:{data:[{message:'Đã nhập file',createdAt:'2026-12-12'}]}})
  const html = render(notices,rows)
  assert.ok(html.includes('Sinh viên A') && html.indexOf('Sinh viên A') < html.indexOf('Đã nhập file'))
  assert.doesNotMatch(render(notices,[]),/dropout-panel/)
})
