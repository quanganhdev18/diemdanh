import { createPublicKey } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { httpError } from './errors.js'

export function googleVerifier(clientId) {
  let keys = new Map(), expires = 0, pending
  async function refresh() {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) throw Error()
    const data = await response.json()
    keys = new Map(data.keys.filter(k => k.kty === 'RSA' && k.alg === 'RS256')
      .map(key => [key.kid, createPublicKey({ key, format: 'jwk' })]))
    const ttl = response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]
    expires = Date.now() + Number(ttl ?? 300) * 1000
  }
  return async credential => {
    if (typeof credential !== 'string' || !credential || credential.length > 8192)
      throw httpError(400, 'Thiếu thông tin Google')
    const invalid = () => httpError(401, 'Không xác thực được tài khoản Google')
    const header = jwt.decode(credential, { complete: true })?.header
    if (header?.alg !== 'RS256' || !header.kid) throw invalid()
    if (Date.now() >= expires) {
      pending ??= refresh().finally(() => { pending = null })
      try { await pending } catch { throw httpError(503, 'Không kết nối được Google') }
    }
    let claims
    try {
      claims = jwt.verify(credential, keys.get(header.kid), {
        algorithms: ['RS256'], audience: clientId, issuer: ['accounts.google.com', 'https://accounts.google.com']
      })
    } catch { throw invalid() }
    if (!claims.sub || !claims.exp || claims.email_verified !== true) throw invalid()
    if (claims.hd !== 'fpt.edu.vn' || typeof claims.email !== 'string' || !/^[^@\s]+@fpt\.edu\.vn$/i.test(claims.email))
      throw httpError(403, 'Cần tài khoản Google @fpt.edu.vn')
    return claims.email.toLowerCase()
  }
}
