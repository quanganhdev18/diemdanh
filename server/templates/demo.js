import { createHash } from 'node:crypto'
import mongoose from 'mongoose'

export function id(key) {
  const hex = createHash('sha256').update('diemdanh-demo-v1/' + key).digest('hex').slice(0,24)
  return new mongoose.Types.ObjectId(hex)
}

export function demoData() {
  const schoolYear = '2026-2027'
  const term = 'Fall'
  const major = { _id:id('major'), name:'Chuyên ngành mẫu 01' }
  const group = { _id:id('group'), code:'DM99001', major:major._id }
  const subjects = [9,18].map((totalSessions,i)=>({
    _id:id('subject/'+i), code:'DEMO0'+(i+1), totalSessions, major:major._id,
  }))
  const classes = subjects.map((subject,i)=>({
    _id:id('class/'+i), name:subject.code+'.01', subject:subject._id, schoolYear, term,
    shift:1, startDate:new Date('2026-10-05'), endDate:new Date('2026-11-14'),
  }))
  const students = Array.from({length:7},(_,i)=>({
    _id:id('student/'+i), code:'PA'+(99001+i), fullName:'Sinh viên mẫu '+String(i+1).padStart(2,'0'), group:group._id,
  }))
  function enrollment(student,course,pattern,componentScore=null,examScore=null) {
    const statuses = {P:'present', A:'absent', M:'makeup'}
    const attendance = [...pattern].map((symbol,index)=>({
      date:new Date(Date.UTC(2026,9,5 + 7*Math.floor(index/3) + 2*(index%3))),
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
  return { majors:[major], groups:[group], subjects, classes, students, enrollments }
}
