import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

test('Trưởng bộ môn chỉ thấy sự kiện được giao và nút đăng xuất', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Layout} = await vite.ssrLoadModule('/src/components/layout/AppLayout.jsx')
  const user = {role:'department_head', username:'truongbomon'}
  function render(path) {
    return renderToStaticMarkup(h(MemoryRouter,{initialEntries:[path]},h(Layout,{user})))
  }
  const page = render('/events')
  assert.match(page,/Sự kiện được giao/)
  assert.match(page,/Đăng xuất/)
  assert.match(page,/Làm mới/)
  assert.doesNotMatch(page,/Thêm sự kiện|Phân công|Tổng quan|Thông báo|Học kỳ|Năm học|Cảnh báo|Import|<nav/)
  for (const path of ['/','/warnings','/notifications','/catalog','/import','/students/123','/accounts']) {
    assert.match(render(path),/<main[^>]*><\/main>/,path)
  }
})

test('Thư viện sự kiện giữ ảnh bìa cũ và cho phép thay, xóa', async t => {
  const vite = await createServer({root:import.meta.dirname,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>vite.close())
  const {default:Gallery} = await vite.ssrLoadModule('/src/components/EventGallery.jsx')
  const event = {_id:'test',name:'Ngày hội'}
  const empty = renderToStaticMarkup(h(Gallery,{event}))
  assert.match(empty,/Thư viện ảnh/)
  assert.match(empty,/Thêm ảnh bìa/)
  event.photoUpdatedAt='2026-12-12'
  const cover = renderToStaticMarkup(h(Gallery,{event}))
  assert.match(cover,/Thay ảnh bìa/)
  assert.match(cover,/Xóa ảnh bìa/)
  assert.ok(cover.includes('/api/events/test/photo?v=2026-12-12'))
})
