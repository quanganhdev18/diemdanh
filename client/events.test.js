import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

test('Trưởng bộ môn và giảng viên chỉ thấy các mục được phân quyền', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Layout} = await vite.ssrLoadModule('/src/components/layout/AppLayout.jsx')
  const user = {role:'department_head', username:'truongbomon'}
  function render(path) {
    return renderToStaticMarkup(h(MemoryRouter,{initialEntries:[path]},h(Layout,{user})))
  }
  const page = render('/events')
  assert.match(page,/Sự kiện/)
  assert.match(page,/Đăng xuất/)
  assert.match(page,/Cảnh báo/)
  assert.match(page,/Sinh viên/)
  assert.match(page,/Thông báo/)
  assert.doesNotMatch(page,/Tổng quan|Import|Tài khoản/)
  user.role='lecturer'
  const lecturer=render('/catalog')
  assert.match(lecturer,/Sinh viên/)
  assert.match(lecturer,/Sự kiện/)
  assert.match(lecturer,/Cảnh báo/)
  assert.match(lecturer,/Thông báo/)
  assert.doesNotMatch(lecturer,/Import|Tài khoản/)
  user.access='event'
  assert.doesNotMatch(render('/events'),/Sinh viên|Cảnh báo/)
})

test('Nộp ZIP hoặc Drive và duyệt theo vai trò', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Plan}=await vite.ssrLoadModule('/src/components/EventPlan.jsx')
  const event={_id:'test',name:'Ngày hội'}
  const render=role=>renderToStaticMarkup(h(Plan,{event,user:{role}}))
  assert.match(render('lecturer'),/Google Drive/)
  assert.match(render('lecturer'),/Gửi kế hoạch/)
  assert.doesNotMatch(render('department_head'),/Gửi kế hoạch/)
  event.planState='pending'
  assert.match(render('department_head'),/Trả lại/)
  assert.doesNotMatch(render('lecturer'),/Trả lại/)
})

test('Chuyển lớp chỉ hiện cho người quản lý, hiển thị đủ lịch sử lớp và chuyên ngành',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Transfers}=await vite.ssrLoadModule('/src/components/Transfers.jsx')
  const student={moves:[{from:'DM00001',to:'DM00002',fromMajor:'M1',toMajor:'M2',by:'admin',at:'2026-12-10'}]}
  const render=canWrite=>renderToStaticMarkup(h(Workspace.Provider,{value:{canWrite,options:{classes:[],majors:[]}}},h(Transfers,{student,rows:[]})))
  assert.equal(render(false),'')
  assert.match(render(true),/DM00001.*M1.*DM00002.*M2.*admin/)
})

test('Thông báo chỉ hiển thị dữ liệu được gửi đến tài khoản',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Notifications}=await vite.ssrLoadModule('/src/pages/Notifications.jsx')
  const notices={data:['Kế hoạch chờ duyệt','Đã trượt điểm danh'].map((message,i)=>({_id:i,message,createdAt:'2026-12-01'}))}
  const html=renderToStaticMarkup(h(Workspace.Provider,{value:{canWrite:true}},h(Notifications,{notices})))
  assert.match(html,/Kế hoạch chờ duyệt/)
  assert.match(html,/Đã trượt điểm danh/)
  assert.doesNotMatch(html,/bảo lưu|thôi học|cấp mã/i)
})

test('Biểu đồ tính tỷ lệ trên danh sách đã lọc, kể cả sự kiện cũ chưa có trạng thái',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Stats}=await vite.ssrLoadModule('/src/components/EventStats.jsx')
  const states={planned:'Chưa tổ chức',ongoing:'Đang tổ chức',completed:'Hoàn thành',cancelled:'Đã hủy'}
  const chart=events=>renderToStaticMarkup(h(Stats,{events,states}))
  assert.equal(chart([]),'')
  const mixed=chart([{}, {state:'completed'}, {state:'completed'}, {state:'ongoing'}])
  assert.match(mixed,/<strong>4<\/strong>/)
  assert.equal(mixed.match(/stroke-dasharray/g).length,3)
  assert.match(mixed,/Hoàn thành<\/span><b>2<\/b><small>50%/)
  assert.match(mixed,/Chưa tổ chức<\/span><b>1<\/b><small>25%/)
  assert.match(chart([{state:'cancelled'}]),/stroke-dasharray="100 100"/)
})

test('Thanh ZIP hiển thị tổng và cảnh báo, lịch sử đã xóa chỉ cho đọc',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Storage}=await vite.ssrLoadModule('/src/components/EventStorage.jsx')
  const {default:Plan}=await vite.ssrLoadModule('/src/components/EventPlan.jsx')
  const render=(n,level)=>renderToStaticMarkup(h(Storage,{bytes:n*1024**3,level}))
  assert.doesNotMatch(render(15,'normal'),/Bộ nhớ sắp đầy/)
  assert.match(render(16,'orange'),/orange.*16.*Bộ nhớ sắp đầy/)
  assert.match(render(21,'red'),/red.*21.*Bộ nhớ sắp đầy/)
  const event={_id:'test',deletedAt:new Date(),planState:'pending',planFile:'file',log:[{action:'delete',at:new Date()}]}
  const html=renderToStaticMarkup(h(Plan,{event,user:{role:'department_head'}}))
  assert.match(html,/Đã dọn ZIP/)
  assert.match(html,/Đã xóa sự kiện/)
  assert.doesNotMatch(html,/Tải ZIP|<button|<form/)
})
