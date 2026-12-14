import test from 'node:test'
import assert from 'node:assert/strict'
import { connectionHint } from './seedConnection.js'

test('Đọc nguyên nhân lồng trong lỗi chọn máy chủ, không in thông tin kết nối',()=>{
  for (const [expected, cause] of [
    ['DNS',{syscall:'querySrv',code:'ETIMEOUT'}],
    ['DNS',{code:'ENOTFOUND'}],
    ['AUTH',{code:18}],
    ['PERMISSION',{code:13}],
    ['TLS',{code:'CERT_HAS_EXPIRED'}],
    ['REFUSED',new AggregateError([{code:'ECONNREFUSED'}])],
    ['NETWORK',{code:'ETIMEDOUT'}],
    ['SERVER_SELECTION',{}],
  ]) {
    const error = new Error('mongodb://hidden:secret@private')
    error.reason = {servers:new Map([['private',{error:{cause}}]])}
    error.cause = error.reason
    const result = connectionHint(error)
    assert.equal(result.split(' ')[0],expected)
    assert.doesNotMatch(result,/hidden|secret|private/)
  }
})
