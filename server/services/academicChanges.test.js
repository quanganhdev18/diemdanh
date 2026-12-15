import {test} from 'node:test'
import assert from 'node:assert/strict'
import {id} from '../templates/demo.js'
import {standingUpdate,withStanding} from '../rules/standing.js'
import {buildRows,filterRows,summarize,WARNING_TYPES} from '../rules/report.js'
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
  assert.equal(summarize(report(1,'AAP')).dropout,0)
  assert.equal(summarize(report(2,'AAP')).dropout,1)
  assert.equal(summarize(filterRows(report(2,'AA'),{block:'1'})).dropout,1)
  assert.equal(report(2,'AAP')[0].majorId,'2')
})

test('Nghỉ liên tiếp một môn không báo bỏ học, lọc Block khớp số cảnh báo',()=>{
  const rows=report(1,'AA')
  assert.equal(rows[1].status,'Cấm thi')
  assert.equal(summarize(rows).dropout,0)
  const first=filterRows(rows,{block:'1'})
  assert.equal(summarize(first).dropout,0)
  assert.equal(first.filter(WARNING_TYPES.dropout).length,0)
  assert.equal(newAlerts(rows,rows).length,0)
  assert.ok(!newAlerts([],rows).some(r=>r.type==='dropout_risk'))
  for(const standing of ['reserved','forced','voluntary']){
    const old=report(2,'AA',standing)
    assert.equal(newAlerts([],old).length,0)
    assert.equal(summarize(old).students,0)
    assert.equal(old.length,2)
  }
})

test('Bảo lưu tính riêng từng đợt và không thể bỏ qua xác nhận sau 9 kỳ',()=>{
  const first={standing:'reserved',leaveStart:6000}
  assert.equal(withStanding(first,6008).canReset,false)
  for(const standing of ['active','reserved'])assert.throws(()=>standingUpdate(first,{standing},6009),{status:409})
  const returned=standingUpdate(first,{standing:'active'},6007)
  const next=standingUpdate(returned,{standing:'reserved',year:2004,term:'Spring'},6012)
  assert.equal(withStanding(next,6012).elapsed,1)
})

test('Chuyển lớp ghi lịch sử và chỉ cập nhật liên kết lớp trên cùng sinh viên',async t=>{
  const student={_id:id('student'),group:id('a')}
  const target=id('b')
  t.mock.method(Student,'findById',()=>({lean:()=>student}))
  t.mock.method(StudentGroup,'findById',v=>({populate(){return this},lean:()=>({
    _id:v,code:target.equals(v)?'B':'A',major:{name:target.equals(v)?'M2':'M1'}
  })}))
  t.mock.method(Student,'findOneAndUpdate',(filter,update)=>{
    assert.deepEqual(filter,{_id:student._id,group:student.group})
    assert.deepEqual(Object.keys(update.$set),['group'])
    assert.equal(update.$push.moves.fromMajor,'M1')
    assert.equal(update.$push.moves.toMajor,'M2')
    assert.equal(update.$push.moves.by,'test')
    return {...student,...update.$set}
  })
  await transfer({params:{id:student._id},body:{group:String(target)},user:{username:'test'}},
    {json:doc=>assert.ok(target.equals(doc.group))})
  await assert.rejects(protectGroup(Student,student,{group:target}),{status:409})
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
  t.mock.method(Department,'findOne',q=>({_id:q.code==='CB'?id('basic'):q._id}))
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
  assert.equal(teaching.status,'Cấm thi')
  assert.equal(own.profileAllowed,true)
  assert.equal(teaching.profileAllowed,false)
  assert.deepEqual(teaching.sessions,[])
  assert.deepEqual(await rows([],[]),[])
})

test('Lịch học kỳ ưu tiên kỳ đào tạo chọn và tự xác định theo khoảng ngày',async t=>{
  const {default:Setting}=await import('../models/Setting.js')
  const {calendar}=await import('./academicChanges.js')
  const periods=[{schoolYear:'2025-2026',term:'Spring',current:true},{schoolYear:'2026-2027',term:'Fall',start:'2000-01-01',end:'2099-12-31'}]
  t.mock.method(Setting,'findOne',async()=>({periods}))
  assert.equal((await calendar()).current.term,'Spring')
  periods[0].current=false
  assert.equal((await calendar()).current.term,'Fall')
})
