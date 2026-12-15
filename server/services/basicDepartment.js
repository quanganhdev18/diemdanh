import Department from '../models/Department.js'
import Subject from '../models/Subject.js'

export const basicName = /^(?:bộ môn\s+)?cơ bản$/iu

export function departmentLabel({code,name}) {
  return code==='CB' && basicName.test(name) ? 'Bộ môn Cơ bản' : name.replace(/^Bộ môn\s+/i,'')
}

export async function initializeBasicDepartment() {
  await Department.init()
  let owner = await Department.findOne({code:'CB'})
  if (!owner) {
    const matches = await Department.find({name:basicName})
    if (matches.length > 1) throw new Error('Có nhiều đơn vị tên Cơ bản. Kiểm tra tên bộ môn trước khi tiếp tục.')
    owner = await Department.findOneAndUpdate(
      matches.length ? {_id:matches[0]._id} : {name:'Bộ môn Cơ bản'},
      {$set:{code:'CB'}},
      {upsert:!matches.length,returnDocument:'after'}
    )
  }
  await Subject.updateMany({shared:true,department:{$ne:owner._id}},{$set:{department:owner._id}})
}
