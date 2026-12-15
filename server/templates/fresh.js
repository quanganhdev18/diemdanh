import { crc32,deflateSync } from 'node:zlib'
import { CFB } from 'xlsx'
import { demoData, id } from './demo.js'
import { currentPeriod } from '../rules/standing.js'
import { buildRows } from '../rules/report.js'

export const lecturerName = 'giangvien'
const day = 86400000
const dateAt = (date,offset) => new Date(date.getTime()+offset*day)
// Synthetic gallery fixtures. No files or photographs from the user's computer.
function sampleImage(index){
  function chunk(type,bytes){
    const out=Buffer.alloc(bytes.length+12)
    out.writeUInt32BE(bytes.length)
    out.write(type,4)
    bytes.copy(out,8)
    out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4)
    return out
  }
  const width=320,height=180
  const header=Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height,4)
  header.set([8,2],8)
  const pixels=Buffer.alloc(height*(width*3+1))
  const base=[0x246caf,0x19887b,0x714eb0,0xb85625][index]
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const color=(x-70-index*50)**2+(y-50)**2<22**2 ? 0xffdb85 :
      y>94+Math.sin(x/39+index)*26 ? base : 0xd6eafb
    pixels.writeUIntBE(color,y*(width*3+1)+1+x*3,3)
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

function plan(name) {
  const zip = CFB.utils.cfb_new()
  CFB.utils.cfb_add(zip,'ke-hoach.txt',Buffer.from([name,'Kế hoạch mẫu','1. Chuẩn bị','2. Tổ chức','3. Tổng kết'].join('\n')))
  return Buffer.from(CFB.write(zip,{type:'buffer',fileType:'zip'}))
}

export function freshData({head,lecturer,admin,training}, now=new Date()) {
  const data=demoData()
  const {majors,groups,subjects,classes,students,enrollments}=data
  const teachers=data.teachers=[lecturerName,'gvdemokhac'].map((username,i)=>({
    _id:id('teacher/'+i), username, fullName:'Giảng viên mẫu 0'+(i+1),
  }))
  teachers[0].user=lecturer._id
  const rooms=data.rooms=[1,2].map(i=>({_id:id('room/'+i),code:'DEMO-0'+i,area:'Khu mẫu'}))
  majors[0].classPrefixes=['DM']
  majors.push({_id:id('major/2'),name:'Chuyên ngành mẫu 02',classPrefixes:['DX']})
  groups.push({_id:id('group/2'),code:'DX99002',major:majors[1]._id})
  data.departments=majors.map((major,i)=>({
    _id:id('department/'+i),name:'Bộ môn mẫu 0'+(i+1),majors:[major._id],
    head:i?null:head._id,lecturers:i?[]:[lecturer._id],
  }))
  data.departments.push({_id:id('department/basic'),code:'CB',name:'Bộ môn Cơ bản',majors:[],head:null,lecturers:[]})
  subjects.push({_id:id('subject/2'),code:'DEMO03',totalSessions:9,major:majors[1]._id})
  subjects.forEach((s,i)=>Object.assign(s,{department:data.departments[i===2?2:0]._id,majors:i===2?majors.map(m=>m._id):[s.major],shared:i===2,name:'Môn mẫu 0'+(i+1),block:i===1?2:1}))
  function course(index,subject,term,start,teacher=0) {
    const s=subjects[subject]
    const startDate=new Date(start)
    return {_id:id('class/'+index),name:s.code+'.01',subject:s._id,schoolYear:term==='Fall'?'2026-2027':'2025-2026',
      term,block:s.block,startDate,endDate:dateAt(startDate,s.totalSessions===9?20:41),
      shift:subject+1,teacher:teachers[teacher]._id,room:rooms[teacher]._id}
  }
  classes.splice(0,classes.length,
    course(0,0,'Fall','2026-09-07'),course(1,1,'Fall','2026-11-02'),
    course(2,2,'Fall','2026-09-07',1),course(3,0,'Summer','2026-05-04'),
    course(4,1,'Spring','2026-02-02'),
    {...course(5,0,'Spring','2023-01-09'),schoolYear:'2022-2023'})
  const period=currentPeriod(now)
  const states=[['reserved',9],['reserved',10],['voluntary'],['forced'],['active'],['active'],['reserved',3]]
  for(const [i,[standing,elapsed]] of states.entries()){
    const n=students.length
    students.push({_id:id('student/'+n),code:'PA'+(99001+n),fullName:'Sinh viên mẫu '+String(n+1).padStart(2,'0'),
      group:groups[i===4?1:0]._id,standing,...(standing==='reserved'?{leaveStart:period-elapsed+1}:{})})
  }
  for(const student of students) student.loginCode=student.code.toLowerCase()
  function add(student,course,count,componentScore,examScore){
    enrollments.push({_id:id('enrollment/'+student+'/'+course),student:students[student]._id,class:classes[course]._id,
      attendance:Array.from({length:count},()=>({status:'present'})),componentScore,examScore})
  }
  add(0,3,9,7,4)
  add(0,4,18,8,7)
  add(1,4,18,6,3)
  add(11,2,9,7,8)
  add(12,0,9,null,null)
  add(12,1,18,8,null)
  for(const i of [7,8,9,10,13])add(i,5,9,7,6)
  for(const e of enrollments){
    const c=classes.find(c=>c._id.equals(e.class))
    e.attendance.forEach((a,i)=>Object.assign(a,{teacher:c.teacher,room:c.room,shift:c.shift,
      date:dateAt(c.startDate,7*Math.floor(i/3)+2*(i%3))}))
  }
  for(const c of classes)c.declaredSize=enrollments.filter(e=>e.class.equals(c._id)).length

  const slot={date:classes[0].startDate,shift:1,room:rooms[0].code,teacher:lecturerName}
  data.scheduleChanges=[{_id:id('schedule'),externalId:99001,requestedAt:dateAt(slot.date,-2),
    studentGroup:groups[0]._id,groupCode:groups[0].code,subjectCode:subjects[0].code,
    requestedBy:lecturerName,department:data.departments[0].name,departmentHead:head.username,
    sessionNo:1,original:slot,proposed:{...slot,shift:2},type:'Chuyển lịch',status:'Chờ duyệt'}]
  data.events=[]
  data.photos=[]
  data.archives=[]
  for(const [i,state] of ['draft','pending','returned','approved'].entries()){
    const folders=['Kế hoạch','Ảnh','Minh chứng'].map((name,j)=>({_id:id('folder/'+i+'/'+j),name}))
    const event={_id:id('event/'+i),name:'Sự kiện mẫu 0'+(i+1),folders,assignee:head._id,
      lecturer:lecturer._id,createdByRole:['super_admin','training','department_head','department_head'][i],planState:state}
    const file={_id:id('zip/'+i),name:'ke-hoach-0'+(i+1)+'.zip',event:event._id,
      folder:folders[0]._id,author:lecturer._id,data:plan(event.name)}
    if(state!=='draft')event.planFile=file._id
    data.events.push(event)
    data.archives.push(file)
    data.photos.push({_id:id('photo/'+i),event:event._id,folder:folders[1]._id,name:'Ảnh mẫu 0'+(i+1),type:'image/png',data:sampleImage(i)})
  }

  data.notices=[]
  const rows=fallRows(data)
  for(const recipient of [admin,training]){
    const warned=new Set()
    for(const row of rows){
      if(!row.subjectWarning && !row.dropoutReason)continue
      const type=row.dropoutReason?'dropout_risk':'fail_risk'
      if(type==='dropout_risk' && warned.has(row.studentId))continue
      if(type==='dropout_risk')warned.add(row.studentId)
      data.notices.push({_id:id('notice/'+recipient.role+'/'+row.studentId+'/'+row.classId),
        recipient:recipient._id,type,student:row.studentId,class:row.classId,
        message:[row.studentCode,row.subjectCode,row.dropoutReason||row.status].join(' · ')})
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
