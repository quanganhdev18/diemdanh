import { once } from 'node:events'
import jwt from 'jsonwebtoken'
import { createApp } from '../app.js'
import Major from '../models/Major.js'
import Department from '../models/Department.js'
import Notification from '../models/Notification.js'
import User from '../models/User.js'
import { writeWorkbook } from './excel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import { detectImport, importAttendance, importClasses, importScores } from './importer.js'
import { undoBatch } from './importHistory.js'
import ImportHistory, { ImportChange } from '../models/ImportHistory.js'
import Setting from '../models/Setting.js'
import { evaluateSubject, STATUS } from '../rules/status.js'
import { toSessions } from '../rules/toSessions.js'

const classes = [['Tên lớp','Mã môn','Ngày bắt đầu','Ngày kết thúc','Ca học','Số buổi','Vắng tối đa','Bù tối đa','Giảng viên'],
  ['DEMO.01','DEMO','01/12/2026','31/12/2026',1,18,3,2,'gv1']]
const header = ['Mã sinh viên','Họ và tên','Tên lớp','Mã môn','Ngày học','Ca học','Trạng thái']
const lesson = (day, status = 0, shift = 1) => ['PA00001','Sinh viên A','IT12345','DEMO',day + '/12/2026',shift,status]
const scores = (a,b) => [['Mã sinh viên','Mã môn','Lớp môn','Điểm thành phần','Điểm thi'],['PA00001','DEMO','DEMO.01',a,b]]
const run = (type, rows, day, extra = {}) => ({ classes:importClasses, attendance:importAttendance, scores:importScores })[type](
  [{ rows }], { type, schoolYear:'2026-2027', term:'Fall', dataDate:'2026-12-' + day,
    user:{username:'admin'}, batch:new mongoose.Types.ObjectId(), uploadedAt:new Date(), dryRun:false, ...extra })
const attend = (day, rows, options) => run('attendance', [header,...rows], day, options)

test('Tự nhận cả ba mẫu, từ chối bảng lạ và bảng nhập nhằng',()=>{
  const attendance = [[...header.slice(0,-1),'Trạng Thái (1 là điểm danh, 0 là vắng)'],lesson(10)]
  for(const [type,rows] of Object.entries({classes,attendance,scores:scores(6,7)})){
    assert.equal(detectImport([{rows}]),type)
  }
  assert.throws(()=>detectImport([{rows:[header]}]),{status:400})
  assert.throws(()=>detectImport([{rows:classes},{rows:attendance}]),{status:400})
  assert.throws(()=>detectImport([{rows:[header.concat(classes[0].slice(2)),lesson(10)]}]),{status:400})
})

test('Không ghi khi khác lớp, môn hoặc Block đã chọn',async t=>{
  const db=await fixture(t)
  for(const scope of [{block:2},{classId:String(new mongoose.Types.ObjectId())},{subjectId:String(new mongoose.Types.ObjectId())}]){
    const result=await attend(10,[lesson(10)],{...scope,dryRun:true})
    assert.equal(result.summary.invalid,1)
    assert.equal(db.Enrollment.size,0)
  }
})

// In-memory storage with real Mongoose casting, change tracking and validation.
async function fixture(t) {
  t.mock.method(Notification,'deleteMany',async()=>({}))
  t.mock.method(Notification,'insertMany',async()=>[])
  for(const model of [Major,Department,User])t.mock.method(model,'find',()=>({session(){return this},lean:async()=>[]}))
  const db = { history:[], changes:[] }
  for (const key of ['CourseClass','Enrollment','Subject','Room','Student','StudentGroup','Teacher']) {
    const Model = mongoose.model(key)
    const docs = db[key] = new Map()
    t.mock.method(Model.collection, 'find', filter => ({
      toArray:async () => [...docs.values()].filter(d => !filter._id || filter._id.$in.some(id => id.equals(d._id))),
    }))
    t.mock.method(Model.collection, 'bulkWrite', async operations => {
      for (const {replaceOne,deleteOne} of operations) {
        if (replaceOne) docs.set(String(replaceOne.filter._id),replaceOne.replacement)
        else docs.delete(String(deleteOne.filter._id))
      }
    })
    t.mock.method(Model, 'exists', () => ({session:async () => false}))
    t.mock.method(Model, 'countDocuments', ({_id}) => ({session:async () => _id.$in.filter(id => docs.has(id)).length}))
    t.mock.method(Model, 'bulkSave', async items => {
      for (const doc of items) {
        await doc.validate()
        docs.set(String(doc._id), doc.toObject())
      }
    })
  }
  t.mock.method(ImportChange, 'insertMany', async changes => db.changes.push(...changes))
  t.mock.method(ImportHistory, 'create', async ([history]) => db.history.push({...history,save:async () => {}}))
  t.mock.method(ImportHistory, 'findById', id => ({session:async () => db.history.find(h => h._id.equals(id))}))
  t.mock.method(ImportChange, 'find', ({batch}) => ({session:() => ({lean:async () => db.changes.filter(c => c.batch.equals(batch))})}))
  t.mock.method(mongoose.connection, 'transaction', work => work(null))
  t.mock.method(Setting, 'updateOne', async () => {})
  db.current = () => [...db.Enrollment.values()][0]
  const preview = await run('classes',classes,10,{dryRun:true})
  assert.equal(db.history.length,0)
  assert.equal((await run('classes',classes,10,{previewId:preview.previewId})).committed,true)
  return db
}

test('Tạo môn 15 buổi qua Excel, bảo vệ quy định đã lưu và nhận mẫu cũ khi có môn',async t=>{
  const db=await fixture(t)
  const row=['TEST.01','TEST','01/12/2026','31/12/2026',1,15,4,0,'gv1']
  assert.equal((await run('classes',[classes[0],row.slice(0,5)],11)).committed,false)
  assert.equal((await run('classes',[classes[0],row],11)).committed,true)
  const subject=[...db.Subject.values()].find(s=>s.code==='TEST')
  assert.deepEqual([subject.totalSessions,subject.maxAbsences,subject.makeupLimit],[15,4,0])
  assert.equal((await run('classes',[classes[0],row.slice(0,5)],12)).committed,true)
  row[5]=12
  assert.equal((await run('classes',[classes[0],row],13,{overwrite:true})).committed,false)
})

test('Mã cũ không tạo lại sinh viên khi nhập điểm danh hoặc điểm',async t=>{
  const db=await fixture(t)
  await attend(10,[lesson(10)])
  const student=[...db.Student.values()][0]
  student.codeHistory=[{from:student.code,to:'PA99999',action:'continue'}]
  student.code='PA99999'
  for(const result of [await attend(11,[lesson(11)]),await run('scores',scores(7,8),11)]){
    assert.equal(result.committed,false)
    assert.match(result.rows[0].errors.join(' '),/Mã sinh viên cũ/)
  }
  assert.equal(db.Student.size,1)
})

test('10/12 + 12/12 thành 2 buổi vắng, nhập lại không trùng, ca khác là buổi mới', async t => {
  const db = await fixture(t)
  await attend(10,[lesson(10)])
  const preview = await attend(12,[lesson(12)],{dryRun:true})
  assert.equal(db.current().attendance.length,1)
  await attend(12,[lesson(12)],{previewId:preview.previewId})
  assert.equal((await attend(12,[lesson(12)])).summary.kept,1)
  assert.equal(db.history.at(-1).changedDocuments,0)
  const result = evaluateSubject({totalSessions:18,sessions:toSessions(db.current().attendance,18)})
  assert.equal(result.absences,2)
  assert.equal(result.status,STATUS.AT_RISK)
  await assert.rejects(attend(12,[lesson(12)],{previewId:preview.previewId}),{status:409})
  await attend(11,[lesson(12,1,2)])
  assert.equal(db.current().attendance.length,3)
})

test('file cũ chỉ bổ sung, hoàn tác khôi phục cả ngày dữ liệu và chặn xung đột', async t => {
  const db = await fixture(t)
  await attend(12,[lesson(10)])
  const first = db.history.at(-1)
  assert.equal((await attend(11,[lesson(10,2)],{overwrite:true})).summary.blocked,1)
  assert.equal((await attend(13,[lesson(10,1)])).summary.kept,1)
  await attend(14,[lesson(10,2)])
  assert.equal(db.current().attendance[0].status,'makeup')
  await assert.rejects(undoBatch(first._id,'admin'),{status:409})
  const latest = db.history.at(-1)
  await undoBatch(latest._id,'admin')
  assert.equal(db.current().attendance[0].status,'absent')
  assert.equal(Object.values(db.current().importMeta)[0].dataDate,'2026-12-12')
  await assert.rejects(undoBatch(latest._id,'admin'),{status:409})
  await attend(13,[lesson(10,1)],{overwrite:true})
  assert.equal(db.current().attendance[0].status,'present')
})

test('điểm được so sánh riêng từng ô, ô trống không xóa điểm, giữ điểm 0', async t => {
  const db = await fixture(t)
  await attend(10,[lesson(10)])
  await run('scores',scores(8,''),14)
  const report = await run('scores',scores(6,0),11,{overwrite:true})
  assert.equal(report.summary.blocked,1)
  assert.deepEqual(report.rows[0].changes.map(c=>c.after),[8,0])
  await run('scores',scores('',7),12,{overwrite:true})
  assert.equal(db.current().componentScore,8)
  assert.equal(db.current().examScore,7)
})

test('bỏ qua giảng viên cũ, lỗi một dòng hoặc trùng buổi chặn cả file', async t => {
  const db = await fixture(t)
  const old = [classes[0],[...classes[1].slice(0,-1),'gv2']]
  await run('classes',classes,14)
  assert.equal((await run('classes',old,12,{overwrite:true})).summary.blocked,1)
  assert.equal(db.Teacher.size,1)
  assert.equal((await attend(12,[lesson(10),lesson(11,9)])).committed,false)
  assert.equal((await attend(12,[lesson(10),lesson(10)])).summary.invalid,2)
  assert.equal(db.Enrollment.size,0)
})

test('Nhận tiền tố, chặn nhập sai lớp quản lý, ca và giảng viên',async t=>{
  const db=await fixture(t)
  const major=new mongoose.Types.ObjectId()
  const classId=[...db.CourseClass.keys()][0]
  await attend(10,[lesson(10)],{majors:[{_id:major,classPrefixes:['IT']}]})
  assert.equal(String([...db.StudentGroup.values()][0].major),String(major))
  const other=lesson(11)
  other[2]='DX12345'
  for(const row of [other,lesson(11,1,2)]){
    const result=await attend(11,[row],{classId,overwrite:true})
    assert.equal(result.committed,false)
  }
  const mismatch=await run('attendance',[[...header,'Giảng viên'],[...lesson(11),'other']],11,{classId})
  assert.equal(mismatch.committed,false)
  assert.equal(db.current().attendance.length,1)
})

test('HTTP nhập CSV, XLSX, lọc ngày upload theo giờ Việt Nam và hoàn tác', async t => {
  const db = await fixture(t)
  t.mock.method(Setting,'findOne',async()=>({periods:[{schoolYear:'2026-2027',term:'Fall',start:'2026-09-01',end:'2026-12-31'}]}))
  const secret = 'import-test'
  const user = new User({username:'admin',role:'super_admin',mustChangePassword:false})
  t.mock.method(User,'findById',async () => user)
  const cookie = 'session=' + jwt.sign({version:0},secret,{subject:String(user._id)})
  const server = createApp({secret}).listen(0,'127.0.0.1')
  t.after(() => new Promise(resolve => server.close(resolve)))
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/import/'
  for (const [type,rows,day,ext] of [
    ['classes',classes,10,'xlsx'],
    ['attendance',[header,lesson(10)],10,'csv'],
    ['scores',scores(8,7),11,'xlsx'],
    ['attendance',[header,lesson(12)],12,'xlsx'],
  ]) {
    const contents = ext === 'csv' ? rows.map(row=>row.join(',')).join('\n') : writeWorkbook('Demo', rows)
    const body = new FormData()
    body.set('file',new Blob([contents]),'demo.'+ext)
    body.set('schoolYear','2026-2027')
    body.set('term','Fall')
    body.set('dataDate','2026-12-'+day)
    const send = async () => (await fetch(base+'auto',{method:'POST',headers:{cookie},body})).json()
    body.set('term','Spring')
    assert.match((await send()).error,/khai báo/)
    body.set('term','Fall')
    const preview = await send()
    assert.equal(preview.type,type)
    assert.equal(preview.committed,false)
    body.set('commit','true')
    assert.ok((await send()).error)
    body.set('previewId',preview.previewId)
    assert.equal((await send()).committed,true)
  }
  assert.equal(db.current().attendance.length,2)
  assert.equal(db.current().componentScore,8)
  const latest = db.history.at(-1)
  t.mock.method(ImportHistory,'find',filter => {
    assert.equal(filter.uploadedAt.$gte.toISOString(),'2026-12-11T17:00:00.000Z')
    assert.equal(filter.uploadedAt.$lt.toISOString(),'2026-12-12T17:00:00.000Z')
    return {sort(){return this},skip(){return this},limit(){return this},lean:async () => [latest]}
  })
  const result = await fetch(base+'history?uploadedDate=2026-12-12',{headers:{cookie}})
  assert.equal((await result.json()).items[0].dataDate,'2026-12-12')
  const undone = await fetch(base+'history/'+latest._id+'/undo',{method:'POST',headers:{cookie}})
  assert.equal(undone.status,200)
  assert.equal(db.current().attendance.length,1)
})
