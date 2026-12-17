import {test} from 'node:test'
import assert from 'node:assert/strict'
import {id} from '../templates/demo.js'
import {buildRows,filterRows,summarize,WARNING_TYPES} from '../rules/report.js'
import {studentHistory} from './studentHistory.js'
import {newAlerts} from './notices.js'
import {subjectFields,transfer,protectGroup} from './academicChanges.js'
import {departmentScope} from './departmentScope.js'
import Student from '../models/Student.js'
import StudentGroup from '../models/StudentGroup.js'
import Teacher from '../models/Teacher.js'
import CourseClass from '../models/CourseClass.js'
import Department from '../models/Department.js'
import Major from '../models/Major.js'
import Subject from '../models/Subject.js'
import Enrollment from '../models/Enrollment.js'

function report(second,pattern,standing='active'){
  return buildRows({students:[{_id:1,standing,group:1}],groups:[{_id:1,major:2}],majors:[],
    subjects:[1,2].map(_id=>({_id,code:'M'+_id,totalSessions:9,major:1})),
    classes:[{_id:1,subject:1,block:1},{_id:2,subject:second,block:2}],
    enrollments:['AAP',pattern].map((p,i)=>({student:1,class:i+1,
      attendance:[...p].map((v,j)=>({date:new Date(j),status:v==='A'?'absent':'present'}))}))})
}

test('Hai lớp một môn không tính hai môn trượt, hai Block khác môn vẫn tính chung kỳ',()=>{
  assert.equal(summarize(report(1,'AAP')).failed,1)
  assert.equal(summarize(report(2,'AAP')).failed,1)
  assert.equal(summarize(filterRows(report(2,'AA'),{block:'1'})).failed,1)
  assert.equal(report(2,'AAP')[0].majorId,'2')
})

test('Nghỉ liên tiếp một môn không báo bỏ học, lọc Block khớp số cảnh báo',()=>{
  const rows=report(1,'AA')
  assert.equal(rows[1].status,'Đã trượt điểm danh')
  assert.equal(summarize(rows).failed,1)
  const first=filterRows(rows,{block:'1'})
  assert.equal(summarize(first).failed,1)
  assert.equal(first.filter(WARNING_TYPES.failed).length,1)
  assert.equal(newAlerts(rows,rows).length,0)
  assert.ok(!newAlerts([],rows).some(r=>r.type==='dropout_risk'))
  for(const standing of ['reserved','forced','voluntary']){
    const old=report(2,'AA',standing)
    assert.equal(newAlerts([],old).length,2)
    assert.equal(summarize(old).students,1)
    assert.equal(old.length,2)
  }
})

test('Lịch sử chỉ tổng hợp điểm danh theo môn, kể cả dữ liệu trước lần đổi mã cũ',async t=>{
  t.mock.method(Student,'findOne',()=>({lean:()=>({_id:'sv',resetBefore:9999})}))
  const items=['Spring','Fall'].map(term=>({
    class:{schoolYear:'2026-2027',term,block:1,name:'COM1031.01',subject:{code:'COM1031',totalSessions:9}},
    attendance:[{date:new Date('2026-09-10'),shift:1,status:'absent'},{date:new Date('2026-09-11'),shift:1,status:'makeup'}]
  }))
  t.mock.method(Enrollment,'find',()=>({populate:()=>({lean:()=>items})}))
  let result
  await studentHistory({params:{id:'sv'}},{json:rows=>{result=rows}})
  assert.deepEqual(result.map(r=>r.period),['Spring 2027','Fall 2026'])
  for(const row of result){
    assert.deepEqual([row.absences,row.makeups,row.totalSessions],[1,1,9])
    assert.ok(!('archived' in row||'history' in row))
  }
})

test('Chuyển lớp ghi lịch sử và chỉ cập nhật liên kết lớp trên cùng sinh viên',async t=>{
  const student={_id:id('student'),major:id('a'),moves:[],save(){return this}}
  const target=id('b')
  t.mock.method(Student.db,'transaction',fn=>fn(null))
  t.mock.method(Student,'findById',()=>({session:()=>student}))
  t.mock.method(Major,'findById',v=>({session:()=>({_id:v,name:target.equals(v)?'M2':'M1'})}))
  await transfer({params:{id:student._id},body:{major:String(target)},user:{username:'test',fullName:'Đào tạo',email:'test@fe.edu.vn'}},
    {json:doc=>assert.ok(target.equals(doc.major))})
  assert.equal(student.moves[0].fullName,'Đào tạo')
  assert.equal(student.moves[0].email,'test@fe.edu.vn')
  assert.equal(student.moves[0].fromMajor,'M1')
  assert.equal(student.moves[0].toMajor,'M2')
  await assert.rejects(protectGroup(Student,student,{major:id('a')}),{status:409})
})

test('Dùng lại bộ môn Cơ bản khi nâng cấp và khi khởi động lại',async t=>{
  const {initializeBasicDepartment}=await import('./basicDepartment.js')
  const existing={_id:id('existing'),name:'Cơ bản',head:id('head')}
  let writes=0
  t.mock.method(Department,'init',async()=>{})
  t.mock.method(Department,'findOne',async()=>existing.code?existing:null)
  t.mock.method(Department,'find',async q=>[existing].filter(d=>q.name.test(d.name)))
  t.mock.method(Department,'findOneAndUpdate',async(q,update,options)=>{
    assert.deepEqual(q,{_id:existing._id})
    assert.equal(options.upsert,false)
    assert.deepEqual(update,{$set:{code:'CB'}})
    writes++
    return Object.assign(existing,update.$set)
  })
  t.mock.method(Subject,'updateMany',async(q,update)=>{
    assert.deepEqual(q,{shared:true,department:{$ne:existing._id}})
    assert.deepEqual(update,{$set:{department:existing._id}})
  })
  await initializeBasicDepartment()
  await initializeBasicDepartment()
  assert.equal(writes,1)
})

test('Nhiều chuyên ngành học môn chuyên môn, chỉ môn dùng chung chuyển sang bộ môn cơ bản',async t=>{
  const majors=[id('a'),id('b')]
  t.mock.method(Major,'countDocuments',()=>2)
  t.mock.method(Department,'findOne',q=>({_id:q.code==='CB'?id('basic'):q.majors===majors[0]?id('owner'):null}))
  const subject={majors,department:id('owner')}
  assert.ok((await subjectFields(subject)).department.equals(id('owner')))
  assert.ok((await subjectFields({...subject,shared:true})).department.equals(id('basic')))
})

test('Giảng viên liên kết bằng ID, danh sách và hồ sơ giới hạn theo học kỳ',async t=>{
  const user={role:'lecturer',_id:id('account'),username:'changed'}
  t.mock.method(Teacher,'distinct',(_,q)=>{assert.deepEqual(q,{user:user._id});return [id('teacher')]})
  t.mock.method(CourseClass,'distinct',(key,q)=>{
    if(key==='subject')return []
    assert.equal(q.schoolYear,'2026-2027')
    assert.equal(q.term,'Fall')
    return [id('class')]
  })
  t.mock.method(Enrollment,'distinct',()=>[id('student')])
  for(const model of [Student,StudentGroup,Subject])t.mock.method(model,'distinct',()=>[])
  assert.deepEqual((await departmentScope(user)).students._id.$in,[])
  assert.deepEqual((await departmentScope(user,{schoolYear:'2026-2027',term:'Fall'})).students._id.$in,[id('student')])
})

test('Cảnh báo liên bộ môn, giới hạn chi tiết ngoài bộ môn, chuyển lớp cập nhật phân ngành',async t=>{
  const {semesterRows}=await import('./report.js')
  const db=[
    [CourseClass,[{_id:'c',subject:'s',block:1}]],
    [Enrollment,[{student:'a',class:'c',attendance:[{date:1,status:'absent'},{date:2,status:'absent'}]}]],
    [Student,[{_id:'a',group:'g'}]],[StudentGroup,[{_id:'g',major:'new'}]],
    [Subject,[{_id:'s',code:'S',totalSessions:9,major:'old'}]],
    [Major,[{_id:'new',name:'M2'}]]
  ]
  for(const [Model,items] of db)t.mock.method(Model,'find',()=>({lean:async()=>items}))
  t.mock.method(Student,'distinct',(_,scope)=>scope._id.$in)
  t.mock.method(Enrollment,'distinct',()=>['a'])
  const query={schoolYear:'2026-2027',term:'Fall'}
  const rows=(a,b)=>semesterRows(query,{head:true,students:{_id:{$in:a}},classes:{_id:{$in:b}}})
  t.mock.method(Department,'findById',id=>({select:()=>({lean:async()=>({majors:[id]})})}))
  assert.equal((await semesterRows({...query,departmentId:'new'})).length,1)
  assert.equal((await semesterRows({...query,departmentId:'old'})).length,0)
  const [own]=await rows(['a'],[])
  const [teaching]=await rows([],['c'])
  assert.equal(own.majorName,'M2')
  assert.ok(!own.dropout&&!teaching.dropout)
  assert.equal(teaching.status,'Đã trượt điểm danh')
  assert.equal(own.profileAllowed,true)
  assert.equal(teaching.profileAllowed,false)
  assert.deepEqual(teaching.sessions,[])
  assert.deepEqual(await rows([],[]),[])
})

test('Tự chọn kỳ đang diễn ra hoặc kỳ kết thúc gần nhất, bỏ qua cờ mặc định cũ',async t=>{
  const {default:Setting}=await import('../models/Setting.js')
  const {calendar,periodForDate}=await import('./academicChanges.js')
  const old={schoolYear:'2025-2026',term:'Summer',current:true,start:'2026-05-01',end:'2026-08-31'}
  const fall={schoolYear:'2026-2027',term:'Fall',start:'2026-09-01',end:'2026-12-25'}
  const spring={schoolYear:'2026-2027',term:'Spring',start:'2027-01-05',end:'2027-04-30'}
  const periods=[spring,old,{schoolYear:'2026-2027',term:'Summer'},fall]
  assert.equal(periodForDate(periods,'2026-01-01'),undefined)
  assert.equal(periodForDate(periods,fall.start),fall)
  assert.equal(periodForDate(periods,fall.end),fall)
  assert.equal(periodForDate(periods,'2026-12-30'),fall)
  assert.equal(periodForDate(periods,spring.start),spring)
  assert.equal(periodForDate(periods,'2027-06-01'),spring)
  t.mock.method(Setting,'findOne',async()=>({periods}))
  t.mock.method(Date,'now',()=>Date.parse('2027-01-04T17:00:00Z'))
  assert.equal((await calendar()).current,spring)
})

test('Tất cả học kỳ lấy đủ các lớp trùng mã nhưng vẫn giới hạn theo phân công',async t=>{
  const {semesterRows}=await import('./report.js')
  const all={schoolYear:'all',term:'all'}
  const classes=['Fall','Spring','Summer'].map((term,i)=>({_id:String(i),schoolYear:'2026-2027',term,subject:'s',name:'COM1031.01',block:1}))
  t.mock.method(CourseClass,'find',filter=>({lean:()=>classes.filter(c=>!filter.term||filter.term===c.term)}))
  t.mock.method(Teacher,'distinct',()=>['teacher'])
  t.mock.method(CourseClass,'distinct',(key,q)=>{
    if(key==='subject')return ['s']
    assert.deepEqual(q,{teacher:{$in:['teacher']}})
    return ['0','1']
  })
  for(const model of [Student,StudentGroup,Enrollment])t.mock.method(model,'distinct',()=>['a'])
  t.mock.method(Enrollment,'find',q=>({lean:()=>q.class.$in.map(id=>({student:'a',class:id,attendance:[{date:new Date(),shift:1,status:'absent'}]}))}))
  for(const [model,data] of [[Student,[{_id:'a'}]],[Major,[]],[StudentGroup,[]],[Subject,[{_id:'s',totalSessions:9}]]])
    t.mock.method(model,'find',()=>({lean:()=>data}))
  const scope=await departmentScope({role:'lecturer',_id:'u'},all)
  assert.deepEqual((await semesterRows(all,scope)).map(r=>r.period),['Fall 2026','Spring 2027'])
  assert.equal((await semesterRows(all,null)).length,3)
  assert.equal((await semesterRows({schoolYear:'2026-2027',term:'Fall'},null)).length,1)
  assert.equal((await semesterRows({...all,classId:'1'},scope)).length,1)
  assert.equal((await semesterRows({...all,classId:'2'},scope)).length,0)
})
