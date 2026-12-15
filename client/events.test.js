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
})

test('Thư viện sự kiện giữ ảnh bìa cũ và cho phép thay, xóa', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Gallery} = await vite.ssrLoadModule('/src/components/EventGallery.jsx')
  const event = {_id:'test',name:'Ngày hội'}
  const empty = renderToStaticMarkup(h(Gallery,{event}))
  assert.match(empty,/Thư viện sự kiện/)
  assert.match(empty,/Thêm ảnh bìa/)
  event.photoUpdatedAt='2026-12-12'
  const cover = renderToStaticMarkup(h(Gallery,{event}))
  assert.match(cover,/Thay ảnh bìa/)
  assert.match(cover,/Xóa ảnh bìa/)
  assert.ok(cover.includes('/api/events/test/photo?v=2026-12-12'))
})

test('Chuyển lớp chỉ hiện cho người quản lý, hiển thị đủ lịch sử lớp và chuyên ngành',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Transfers}=await vite.ssrLoadModule('/src/components/Transfers.jsx')
  const student={moves:[{from:'DM00001',to:'DM00002',fromMajor:'M1',toMajor:'M2',by:'admin',at:'2026-12-10'}]}
  const render=canWrite=>renderToStaticMarkup(h(Workspace.Provider,{value:{canWrite,options:{groups:[],majors:[]}}},h(Transfers,{student})))
  assert.equal(render(false),'')
  assert.match(render(true),/DM00001.*M1.*DM00002.*M2.*admin/)
})

test('Hồ sơ hiện đúng thao tác cấp mã và chỉ quản lý xem được lịch sử mã',async t=>{
  const vite=await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {Workspace}=await vite.ssrLoadModule('/src/context/AuthContext.jsx')
  const {default:Standing}=await vite.ssrLoadModule('/src/components/Standing.jsx')
  const student={admission:6069,standing:'reserved',canContinue:true,leaveStart:6070,elapsed:9}
  const render=canWrite=>renderToStaticMarkup(h(Workspace.Provider,{value:{canWrite}},h(Standing,{student})))
  assert.match(render(true),/Spring 2023/)
  assert.match(render(true),/Đổi mã để học tiếp môn nợ/)
  student.canContinue=false
  student.canReset=true
  student.codeHistory=[{_id:'1',from:'PA10001',to:'PA10002',by:'admin',action:'continue',period:6078,at:'2026-01-01'}]
  assert.match(render(true),/Cấp mã mới và học lại từ đầu/)
  assert.match(render(true),/PA10001 → PA10002/)
  assert.doesNotMatch(render(false),/PA10001|newCode|Lưu trạng thái/)
})
