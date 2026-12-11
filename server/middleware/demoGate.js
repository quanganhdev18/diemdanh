import { timingSafeEqual } from 'node:crypto'

// Khóa tạm cho bản demo vì chưa có đăng nhập. Bỏ khi làm xong bước 1.
export function demoGate() {
  const { DEMO_USER, DEMO_PASSWORD, NODE_ENV } = process.env
  if (!DEMO_PASSWORD) {
    if (NODE_ENV === 'production') throw new Error('Phải đặt DEMO_USER và DEMO_PASSWORD khi deploy')
    return (req, res, next) => next()
  }
  const expected = Buffer.from(`${DEMO_USER ?? 'demo'}:${DEMO_PASSWORD}`)
  return (req, res, next) => {
    const given = Buffer.from((req.headers.authorization ?? '').replace(/^Basic /, ''), 'base64')
    if (given.length === expected.length && timingSafeEqual(given, expected)) return next()
    res.set('WWW-Authenticate', 'Basic realm="demo"').status(401).json({ error: 'Cần mật khẩu demo' })
  }
}
