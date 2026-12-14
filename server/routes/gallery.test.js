import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import { createApp } from '../app.js'
import AcademicEvent from '../models/AcademicEvent.js'
import EventArchive from '../models/EventArchive.js'
import EventPhoto from '../models/EventPhoto.js'
import User from '../models/User.js'

const png = Buffer.from('89504e470d0a1a0a','hex')
const jpeg = Buffer.from('ffd8ff','hex')
const id = () => new mongoose.Types.ObjectId()

test('Thư viện ảnh sự kiện qua HTTP',async t=>{
  const secret = 'test-gallery'
  const users = ['super_admin','training','department_head','department_head'].map(role=>
    new User({_id:id(),role,mustChangePassword:false}))
  const [admin,training,head,other] = users
  const event = new AcademicEvent({name:'Demo',assignee:head._id})
  t.mock.method(EventArchive,'find',()=>({sort:()=>({lean:async()=>[]})}))
  t.mock.method(EventArchive,'exists',()=>({session:async()=>false}))
  const photos = new Map()
  const visible = filter => event._id.equals(filter._id) && (!filter.assignee || event.assignee.equals(filter.assignee))
  const lookup = filter => {
    const photo = photos.get(String(filter._id))
    return photo?.event.equals(filter.event) ? photo : null
  }
  t.mock.method(User,'findById',async key=>users.find(user=>user._id.equals(key)))
  t.mock.method(mongoose.connection,'transaction',async work=>{
    const snapshot = new Map(photos)
    try {return await work(null)} catch(err) {
      photos.clear()
      for(const [key,value] of snapshot) photos.set(key,value)
      throw err
    }
  })
  t.mock.method(AcademicEvent,'findOne',filter=>({select:async ()=>visible(filter)?event:null}))
  t.mock.method(AcademicEvent,'findOneAndUpdate',async filter=>visible(filter)?event:null)
  t.mock.method(AcademicEvent,'updateOne',async (filter,update)=>{
    if(!visible(filter)) return {matchedCount:0}
    if(update.$push) event.folders.push(update.$push.folders)
    if(update.$set) event.folders.id(filter['folders._id']).name=update.$set['folders.$.name']
    if(update.$pull) event.folders.pull(update.$pull.folders._id)
    return {matchedCount:1}
  })
  t.mock.method(EventPhoto,'insertMany',async items=>{
    for(const item of items) {
      const photo = new EventPhoto(item)
      await photo.validate()
      photos.set(String(photo._id),photo)
    }
  })
  t.mock.method(EventPhoto,'find',filter=>({sort:()=>({lean:async()=>[...photos.values()]
    .filter(p=>p.event.equals(filter.event)).map(p=>({_id:p._id,name:p.name,folder:p.folder}))})}))
  t.mock.method(EventPhoto,'findOne',filter=>({select:async()=>lookup(filter)}))
  t.mock.method(EventPhoto,'updateOne',async (filter,update)=>{
    const photo = lookup(filter)
    if(!photo) return {matchedCount:0}
    photo.set(update.$set)
    return {matchedCount:1}
  })
  t.mock.method(EventPhoto,'deleteOne',async filter=>({deletedCount:lookup(filter) && photos.delete(filter._id)?1:0}))
  t.mock.method(EventPhoto,'deleteMany',async filter=>{
    let deletedCount = 0
    for(const [key,p] of photos) if(p.event.equals(filter.event) && p.folder?.equals(filter.folder)){
      photos.delete(key)
      deletedCount++
    }
    return {deletedCount}
  })
  const server = createApp({secret}).listen(0,'127.0.0.1')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  await once(server,'listening')
  const base = 'http://127.0.0.1:'+server.address().port+'/api/events/'+event._id
  async function call(user,method,path,body,status=204) {
    const headers = {cookie:'session='+jwt.sign({version:0},secret,{subject:String(user._id)})}
    if (!(body instanceof FormData)) {
      headers['Content-Type']='application/json'
      body = JSON.stringify(body)
    }
    const response = await fetch(base+path,{method,headers,body})
    assert.equal(response.status,status,method+' '+path+' '+user.role)
    return response
  }
  function files(folder,images,key='photos'){
    const form = new FormData()
    if(folder) form.set('folder',folder)
    for(const image of images) form.append(key,new Blob([image]),'demo.png')
    return form
  }

  for (const user of [admin,training,head]) {
    await t.test(user.role+' tạo, đổi tên, tải nhiều ảnh, chuyển và xóa',async()=>{
      const folder = await (await call(user,'POST','/folders',{name:'Ngày hội'},201)).json()
      const path = '/folders/'+folder._id
      await call(user,'POST','/folders',{name:'ngày hội'},409)
      await call(user,'PATCH',path,{name:'Kỷ niệm'})
      await call(user,'POST','/photos',files(folder._id,[png,Buffer.from('bad')]),400)
      assert.equal(photos.size,0)
      await call(user,'POST','/photos',files(String(id()),[png]),404)
      await call(user,'POST','/photos',files(folder._id,[png,jpeg]),201)
      const gallery = await (await call(user,'GET','/gallery',undefined,200)).json()
      assert.equal(gallery.folders[0].name,'Kỷ niệm')
      assert.equal(gallery.photos.length,2)
      const photo = '/photos/'+gallery.photos[0]._id
      await call(other,'GET',photo,undefined,404)
      await call(other,'DELETE',path,undefined,404)
      await call(other,'POST','/photos',files(folder._id,[png]),404)
      await call(other,'PATCH',photo,{name:'test'},404)
      await call(other,'DELETE',photo,undefined,404)
      await call(user,'PUT',photo,files(null,[jpeg],'photo'))
      const result = await call(user,'GET',photo,undefined,200)
      assert.equal(result.headers.get('content-type'),'image/jpeg')
      assert.deepEqual(Buffer.from(await result.arrayBuffer()),jpeg)
      await call(user,'PATCH',photo,{name:'Đã sửa',folder:null})
      await call(user,'DELETE',path+'?count=0',undefined,409)
      assert.equal(photos.size,2)
      await call(user,'DELETE',path+'?count=1')
      assert.equal(event.folders.length,0)
      assert.equal(photos.size,1)
      assert.equal(photos.get(gallery.photos[0]._id).name,'Đã sửa')
      await call(user,'DELETE',photo)
      assert.equal(photos.size,0)
    })
  }
  await call(other,'GET','/gallery',undefined,404)
  await call(other,'POST','/folders',{name:'Sai quyền'},404)
  await call(other,'DELETE','/photo',undefined,404)
  await call(head,'DELETE','/photo')
  await call(head,'POST','/photos',files(null,Array(11).fill(png)),400)
  const foreign = new EventPhoto({event:id(),name:'Other'})
  photos.set(String(foreign._id),foreign)
  await call(head,'GET','/photos/'+foreign._id,undefined,404)
  await call(head,'DELETE','/photos/'+foreign._id,undefined,404)
})
