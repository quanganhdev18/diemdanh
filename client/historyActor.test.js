import test from 'node:test'
import assert from 'node:assert/strict'
import {historyActor} from './src/historyActor.js'

test('Lịch sử hiển thị họ tên và email, giữ thông tin còn có của bản ghi cũ',()=>{
  assert.equal(historyActor({by:'training',fullName:'Cán bộ',email:'test@fe.edu.vn'}),'Cán bộ · test@fe.edu.vn')
  assert.equal(historyActor({by:'admin'}),'admin · Chưa có email')
  assert.equal(historyActor({username:'training',email:'test@fe.edu.vn'}),'training · test@fe.edu.vn')
  assert.equal(historyActor({by:'test@fe.edu.vn'}),'Chưa có họ tên · test@fe.edu.vn')
})
