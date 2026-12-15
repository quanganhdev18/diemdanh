import test from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import { CFB } from 'xlsx'
import User from '../models/User.js'
import Setting from '../models/Setting.js'
import ImportHistory,{ImportChange} from '../models/ImportHistory.js'
import { models,writeFresh } from './freshSeed.js'
import { validZip } from '../routes/plans.js'
import { withStanding } from '../rules/standing.js'
import { id } from '../templates/demo.js'

test('Làm mới hai lần, giữ tài khoản và liên kết giảng viên, khôi phục đủ ba mẫu nhập',async t=>{
  const users=new Map(['super_admin','training','department_head','lecturer'].map((role,i)=>{
    const username=['superadmin','quanlydaotao','truongbomon','khac'][i]
    return [username,{_id:id(username),username,role,passwordHash:'unchanged-'+i,sessionVersion:5,isLocked:i===3}]
  }))
  const before=[...users.values()].map(u=>({...u}))
  t.mock.method(Setting,'updateOne',async()=>({}))
  t.mock.method(User,'findOne',({username})=>({session:async()=>users.get(username)}))
  t.mock.method(User,'create',async ([doc])=>users.set(doc.username,new User(doc)))
  const db={}
  for(const [key,model] of Object.entries({...models,history:ImportHistory,changes:ImportChange})){
    const store=db[key]=new Map()
    const put=item=>store.set(String(item._id),item.toObject())
    t.mock.method(model,'deleteMany',async()=>store.clear())
    t.mock.method(model,'insertMany',async items=>{
      for(const item of items){
        const doc=new model(item)
        await doc.validate()
        put(doc)
      }
    })
    t.mock.method(model.collection,'find',filter=>({
      toArray:async()=>[...store.values()].filter(doc=>!filter._id||filter._id.$in.some(v=>v.equals(doc._id)))
    }))
    t.mock.method(model,'bulkSave',async docs=>{
      for(const doc of docs){await doc.validate();put(doc)}
    })
  }
  t.mock.method(ImportHistory,'create',async ([doc])=>db.history.set(String(doc._id),doc))
  t.mock.method(ImportHistory,'countDocuments',()=>({session:async()=>db.history.size}))
  t.mock.method(models.enrollments,'findOne',q=>({session:async()=>[...db.enrollments.values()]
    .find(e=>e.class.equals(q.class)&&e.student.equals(q.student))}))
  const first=await writeFresh(null)
  assert.deepEqual(first.created.map(c=>c.username),['giangvien'])
  const lecturer=users.get('giangvien')
  assert.equal(lecturer.mustChangePassword,true)
  assert.ok(await bcrypt.compare(first.created[0].password,lecturer.passwordHash))
  const second=await writeFresh(null)
  assert.deepEqual(second.created,[])
  assert.equal(users.get('giangvien'),lecturer)
  for(const original of before)assert.deepEqual(users.get(original.username),original)
  assert.equal(users.size,5)
  assert.equal(db.students.size,14)
  assert.equal(db.enrollments.size,19)
  assert.deepEqual([...db.history.values()].map(h=>h.type),['classes','attendance','scores'])
  assert.ok([...db.history.values()].every(h=>h.changedDocuments>0))
  assert.equal(second.report.fall2026.dropout,1)
  const students=[...db.students.values()].map(s=>withStanding(s))
  assert.equal(students.filter(s=>s.canReset).length,1)
  assert.equal(students.filter(s=>s.elapsed===9).length,1)
  const basic=[...db.departments.values()].find(d=>d.name==='Bộ môn Cơ bản')
  assert.deepEqual(basic.majors,[])
  assert.equal(db.departments.size,3)
  assert.ok([...db.subjects.values()].find(s=>s.shared).department.equals(basic._id))
  const dept=[...db.departments.values()].find(d=>d.head)
  assert.ok(dept.lecturers[0].equals(lecturer._id))
  const teacher=[...db.teachers.values()].find(t=>t.username===lecturer.username)
  assert.ok([...db.classes.values()].some(c=>c.teacher.equals(teacher._id)))
  for(const event of db.events.values()){
    assert.ok(event.lecturer.equals(lecturer._id))
    assert.ok(event.assignee.equals(dept.head))
    if(event.planFile){
      const file=db.archives.get(String(event.planFile))
      assert.ok(file.author.equals(lecturer._id))
      const bytes=Buffer.from(file.data.buffer)
      assert.ok(validZip(bytes))
      assert.ok(CFB.find(CFB.read(bytes,{type:'buffer'}),'ke-hoach.txt'))
    }
  }
  users.get('giangvien').role='training'
  await assert.rejects(writeFresh(null),/vai trò khác/)
  assert.equal(db.students.size,14)
})
