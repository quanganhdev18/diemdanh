import mongoose from 'mongoose'

// Never print driver messages, connection strings or server addresses.
export function connectionHint(error) {
  const errors = new Set([error])
  for (const e of errors) {
    if (e.cause) errors.add(e.cause)
    if (e.reason) errors.add(e.reason)
    for (const server of e.servers?.values?.() ?? []) {
      if (server.error) errors.add(server.error)
    }
    if (Array.isArray(e.errors)) for (const child of e.errors) if (child) errors.add(child)
  }
  const all = [...errors]
  const has = (...codes) => all.some(e => codes.includes(e.code))
  if (error.message === 'MISSING_URI') return 'MISSING_URI · Thiếu MONGODB_URI.'
  if (error.name === 'MongoParseError') return 'URI · Kiểm tra định dạng MONGODB_URI.'
  if (has(18) || all.some(e => /bad auth|authentication failed/i.test(e.message))) {
    return 'AUTH · Kiểm tra Database User, mật khẩu đã mã hóa ký tự đặc biệt và authSource.'
  }
  if (has(13)) return 'PERMISSION · Kiểm tra quyền của Database User trên database đích.'
  if (has('ENOTFOUND','EAI_AGAIN','ENODATA','ESERVFAIL') ||
      all.some(e => /^(querySrv|queryTxt|getaddrinfo)/i.test(e.syscall))) {
    return 'DNS · Không phân giải được địa chỉ MongoDB. Kiểm tra DNS, địa chỉ cluster và trạng thái cluster.'
  }
  if (all.some(e => /CERT|SSL|TLS/.test(e.code) || /certificate|SSL|TLS/i.test(e.message))) {
    return 'TLS · Kiểm tra chứng chỉ, giờ hệ thống và kết nối TLS tới cluster.'
  }
  if (has('ECONNREFUSED')) return 'REFUSED · Máy chủ từ chối kết nối. Kiểm tra máy chủ và cổng MongoDB.'
  const network = has('ETIMEDOUT','ETIMEOUT','ECONNRESET','ENETUNREACH','EHOSTUNREACH') ||
    all.some(e => e.name === 'MongoNetworkTimeoutError')
  return (network ? 'NETWORK' : 'SERVER_SELECTION') +
    ' · Kiểm tra cluster đang chạy, IP của máy chạy lệnh trong Atlas IP Access List và kết nối ra cổng 27017.'
}

export async function connectForSeed(checkOnly) {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MISSING_URI')
  const options = { serverSelectionTimeoutMS: 30000, connectTimeoutMS: 10000 }
  // A separate, model-free client keeps checks free of collection/index creation.
  if (checkOnly) {
    const client = new mongoose.mongo.MongoClient(uri, options)
    try {
      await client.connect()
      await client.db().command({ ping: 1 })
    } finally {
      await client.close()
    }
  } else {
    await mongoose.connect(uri, options)
  }
}
