import {historyActor} from '../services/historyActor.js'
import { CFB } from 'xlsx'
import { demoData, id } from './demo.js'
import { buildRows } from '../rules/report.js'

export const lecturerName = 'giangvien'
const day = 86400000
const dateAt = (date,offset) => new Date(date.getTime()+offset*day)
function plan(name) {
  const zip = CFB.utils.cfb_new()
  CFB.utils.cfb_add(zip,'ke-hoach.txt',Buffer.from([name,'Kế hoạch mẫu','1. Chuẩn bị','2. Tổ chức','3. Tổng kết'].join('\n')))
  return Buffer.from(CFB.write(zip,{type:'buffer',fileType:'zip'}))
}

export function freshData({head,lecturer,eventOnly,inactive,admin,training}, now=new Date()) {
  const data=demoData()
  const {majors,subjects,classes,students,enrollments}=data
  const teachers=data.teachers=[lecturer,eventOnly,inactive].map((u,i)=>({
    _id:id('teacher/'+i), username:u.username, user:u._id, email:u.email||u.username+'@fpt.edu.vn',
    fullName:u.fullName||'Giảng viên mẫu 0'+(i+1),
  }))
  data.rooms=[]
  const cntt=data.departments.find(d=>d.name==='CNTT')
  Object.assign(cntt,{head:head._id,lecturers:teachers.map(t=>t.user)})
  const basic=data.departments.find(d=>d.code==='CB')
  subjects.push({_id:id('subject/2'),code:'COM1002',totalSessions:9,major:majors[1]._id,
    department:basic._id,majors:majors.map(m=>m._id),shared:true})
  subjects.forEach((s,i)=>Object.assign(s,{name:'Môn mẫu 0'+(i+1),block:i===1?2:1}))
  function course(index,subject,term,start,teacher=0) {
    const s=subjects[subject]
    const startDate=new Date(start)
    return {_id:id('class/'+index),name:s.code+'.01',subject:s._id,schoolYear:term==='Fall'?'2026-2027':'2025-2026',
      term,block:s.block,startDate,endDate:dateAt(startDate,s.totalSessions===9?20:41),
      shift:subject+1,teacher:teachers[teacher]._id}
  }
  classes.splice(0,classes.length,
    course(0,0,'Fall','2026-09-07'),course(1,1,'Fall','2026-11-02'),
    course(2,2,'Fall','2026-09-07'),course(3,0,'Summer','2026-05-04'),
    course(4,1,'Spring','2026-03-02'),
    course(5,2,'Summer','2026-05-11'))
  for(let i=0;i<7;i++){
    const n=students.length
    students.push({_id:id('student/'+n),code:'PA'+(99001+n),fullName:'Sinh viên mẫu '+String(n+1).padStart(2,'0'),
      major:majors[i===4?1:0]._id,cohort:i===4?'K21':'K20'})
  }
  for(const student of students)student.loginCode=student.code.toLowerCase()
  function add(student,course,count){
    enrollments.push({_id:id('enrollment/'+student+'/'+course),student:students[student]._id,class:classes[course]._id,
      attendance:Array.from({length:count},()=>({status:'present'}))})
  }
  add(0,3,9)
  add(0,4,18)
  add(1,4,18)
  add(11,2,9)
  add(12,0,9)
  add(12,1,18)
  for(const i of [7,8,9,10,13])add(i,5,9)
  for(const e of enrollments){
    const c=classes.find(c=>c._id.equals(e.class))
    e.attendance.forEach((a,i)=>Object.assign(a,{teacher:c.teacher,shift:c.shift,
      date:dateAt(c.startDate,7*Math.floor(i/3)+2*(i%3))}))
  }
  Object.assign(classes[1],{interCampus:true,partnerCampus:'Hà Nội'})
  for(const e of enrollments){
    for(const a of e.attendance){
      if(a.status==='absent')a.absenceReason='Ốm'
      if(a.status==='makeup'){
        Object.assign(a,{absenceReason:'Việc gia đình',adjusted:true})
        e.corrections=[{date:a.date,shift:a.shift,action:'makeup',from:'absent',to:'makeup',
          reason:a.absenceReason,...historyActor(lecturer),at:dateAt(a.date,1)}]
      }
    }
  }
  for(const c of classes)c.declaredSize=enrollments.filter(e=>e.class.equals(c._id)).length

  data.scheduleChanges=[]
  data.groups=[]
  data.events=[]
  data.photos=[]
  data.archives=[]
  for(const [i,state] of ['draft','pending','returned','approved'].entries()){
    const folders=['Kế hoạch'].map((name,j)=>({_id:id('folder/'+i+'/'+j),name}))
    const event={schoolYear:'2026-2027',term:'Fall',category:['Seminar','Workshop','Ngoại khóa','Khác'][i],_id:id('event/'+i),name:'Sự kiện mẫu 0'+(i+1),folders,assignee:head._id,
      lecturer:lecturer._id,createdByRole:['super_admin','training','department_head','department_head'][i],planState:state}
    const owner=i===0||i===2?eventOnly:lecturer
    event.lecturer=owner._id
    event.state=state==='approved'?'ongoing':'planned'
    if(state!=='draft'){
      const file={_id:id('zip/'+i),name:'ke-hoach-0'+(i+1)+'.zip',event:event._id,
        folder:folders[0]._id,author:owner._id,data:plan(event.name)}
      event.planFile=file._id
      event.log=[{action:'submit',file:file._id,...historyActor(owner),at:dateAt(now,-2)}]
      if(state!=='pending')event.log.push({action:state==='returned'?'return':'approve',file:file._id,
        reason:state==='returned'?'Bổ sung lịch trình và dự toán kinh phí.':'',...historyActor(head),at:dateAt(now,-1)})
      data.archives.push(file)
    }
    data.events.push(event)
  }

  data.notices=data.events.map((event,i)=>({_id:id('event-notice/'+i),event:event._id,type:'event',
    recipient:i===1?head._id:event.lecturer,
    message:event.name+' · '+['Phân công mới','Kế hoạch chờ duyệt','Trả lại kế hoạch · '+event.log?.at(-1)?.reason,'Đã duyệt kế hoạch'][i]}))
  const rows=fallRows(data)
  for(const recipient of [admin,training]){
    for(const row of rows){
      if(!row.subjectWarning)continue
      const type='fail_risk'
      data.notices.push({_id:id('notice/'+recipient.role+'/'+row.studentId+'/'+row.classId),
        recipient:recipient._id,type,student:row.studentId,class:row.classId,
        message:[row.studentCode,row.subjectCode,row.status].join(' · ')})
    }
    data.notices.push({_id:id('import/'+recipient.role),recipient:recipient._id,type:'import_result',
      message:'Đã nhập dữ liệu mẫu Fall 2026',readAt:now})
  }
  return data
}

export function fallRows(data){
  const classes=data.classes.filter(c=>c.term==='Fall')
  return buildRows({...data,classes,enrollments:data.enrollments.filter(e=>classes.some(c=>c._id.equals(e.class)))})
}
