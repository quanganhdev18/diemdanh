import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { createApp } from '../app.js'

test('Google chỉ cấp phiên cho tài khoản đã được phép', async t => {
  const {publicKey,privateKey} = generateKeyPairSync('rsa',{modulusLength:2048})
  const key = {...publicKey.export({format:'jwk'}), kid:'test', alg:'RS256'}
  const secret = randomUUID()
  const app = createApp({mode:'google',clientId:'test',secret})
  const server = app.listen(0,'127.0.0.1')
  t.after(() => server.close())
  await once(server,'listening')
  const http = globalThis.fetch
  t.mock.method(globalThis,'fetch',async url => {
    assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({keys:[key]})
  })
  const call = (path,body,cookie='') => http('http://127.0.0.1:'+server.address().port+'/api/auth/'+path,{
    method:body?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:body ? JSON.stringify(body) : undefined
  })
  const user = new User({username:'test',email:'test@fpt.edu.vn',role:'training'})
  t.mock.method(User,'findOne',async filter => filter.email===user.email &&
    filter.googleEnabled===user.googleEnabled && filter.isLocked.$ne!==user.isLocked ? user : null)
  t.mock.method(User,'findOneAndUpdate',async () => user)
  t.mock.method(User,'findById',async () => user)
  const login = overrides => call('google',{credential:jwt.sign({
    sub:'test',iss:'https://accounts.google.com',aud:'test',email:user.email,
    hd:'fpt.edu.vn',email_verified:true,exp:Math.floor(Date.now()/1000)+120,...overrides
  },privateKey,{algorithm:'RS256',keyid:'test'})})
  assert.equal((await call('login',{})).status,403)
  const old = jwt.sign({version:0,sub:user.id},secret)
  assert.equal((await call('me',null,'session='+old)).status,401)
  assert.equal((await login()).status,403)
  user.googleEnabled = true
  for (const claims of [{aud:'other'},{iss:'other'},{exp:1},{email_verified:false}])
    assert.equal((await login(claims)).status,401)
  for (const claims of [{hd:'fe.edu.vn'},{email:'test@fe.edu.vn'},{email:'unknown@fpt.edu.vn'}])
    assert.equal((await login(claims)).status,403)
  user.isLocked = true
  assert.equal((await login()).status,403)
  user.isLocked = false
  const result = await login()
  assert.equal(result.status,200)
  assert.equal((await result.json()).passwordChangeRequired,false)
  const cookie = result.headers.get('set-cookie').split(';')[0]
  assert.equal((await call('me',null,cookie)).status,200)
  user.googleEnabled = false
  assert.equal((await call('me',null,cookie)).status,401)
})
