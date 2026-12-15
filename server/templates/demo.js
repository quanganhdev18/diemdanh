import { createHash } from 'node:crypto'
import mongoose from 'mongoose'

export function id(key) {
  const hex = createHash('sha256').update('diemdanh-demo-v1/' + key).digest('hex').slice(0,24)
  return new mongoose.Types.ObjectId(hex)
}

export function demoData() {
  const schoolYear = '2026-2027'
  const term = 'Fall'
  const majors = [
    {_id:id('major'),name:'Lập trình web',classPrefixes:['WD']},
    {_id:id('major/2'),name:'Ứng dụng phần mềm',classPrefixes:['UD']},
  ]
  const groups = [
    {_id:id('group'),code:'WD20301',major:majors[0]._id},
    {_id:id('group/2'),code:'UD21302',major:majors[1]._id},
  ]
  const departments = [
    {_id:id('department/0'),name:'CNTT',majors:majors.map(m=>m._id)},
    {_id:id('department/1'),name:'TKĐH',majors:[]},
    {_id:id('department/2'),name:'Digital Marketing',majors:[]},
    {_id:id('department/basic'),code:'CB',name:'Bộ môn Cơ bản',majors:[]},
  ]
  const subjects = [9,18].map((totalSessions,i)=>({
    _id:id('subject/'+i), code:['COM1001','SOF1001'][i], totalSessions,
    department:departments[0]._id,major:majors[i]._id,
    majors:i?[majors[1]._id,majors[0]._id]:[majors[0]._id],
  }))
  const classes = subjects.map((subject,i)=>({
    _id:id('class/'+i), name:subject.code+'.01', subject:subject._id, schoolYear, term,
    block:i+1,shift:1,startDate:new Date(i?'2026-11-02':'2026-10-05'),endDate:new Date(i?'2026-12-13':'2026-10-25'),
  }))
  const students = Array.from({length:7},(_,i)=>({
    _id:id('student/'+i), code:'PA'+(99001+i), fullName:'Sinh viên mẫu '+String(i+1).padStart(2,'0'),
    group:groups[i===2||i===6?1:0]._id,
  }))
  function enrollment(student,course,pattern,componentScore=null,examScore=null) {
    const statuses = {P:'present', A:'absent', M:'makeup'}
    const attendance = [...pattern].map((symbol,index)=>({
      date:new Date(classes[course].startDate.getTime()+(7*Math.floor(index/3)+2*(index%3))*86400000),
      shift:1, status:statuses[symbol],
    }))
    return { _id:id('enrollment/'+student+'/'+course), student:students[student]._id,
      class:classes[course]._id, attendance, componentScore, examScore }
  }
  const enrollments = [
    enrollment(0,0,'PMP'), enrollment(1,0,'PAP'), enrollment(2,1,'PPAA'),
    enrollment(3,0,'AAPPPPPPP'), enrollment(3,1,'AAAAPPPPPPPPPPPPPP'),
    enrollment(4,0,'PPPPPPPPP',8,7), enrollment(5,0,'PPPPPPPPP',7,4),
    enrollment(6,1,'P'.repeat(18),4,null),
  ]
  return { departments, majors, groups, subjects, classes, students, enrollments }
}
