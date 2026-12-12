import { useEffect, useState } from 'react'

export async function api(path, { method = 'GET', body, signal } = {}) {
  const form = body instanceof FormData
  let res
  try {
    res = await fetch('/api' + path, { method, signal, credentials: 'same-origin',
      headers: body && !form ? { 'Content-Type': 'application/json' } : {},
      body: form ? body : JSON.stringify(body) })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Không kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.', { cause: error })
  }
  if (res.status === 204) return null
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-ended'))
  let data
  try {
    data = await res.json()
  } catch (error) {
    if (error.name === 'AbortError') throw error
    const message = res.status >= 500 ? 'Máy chủ tạm thời không phản hồi đúng.' : 'API trả về dữ liệu không hợp lệ.'
    throw new Error(`${message} (HTTP ${res.status})`, { cause: error })
  }
  if (!res.ok) {
    if (res.status === 403 && data?.error === 'Cần đổi mật khẩu') window.dispatchEvent(new Event('password-required'))
    throw new Error(data?.error || `Yêu cầu thất bại (HTTP ${res.status})`)
  }
  return data
}

export function useLoad(path, version = 0, { keepPrevious = false } = {}) {
  const key = JSON.stringify([path, version])
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ key, path, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ key, error: error.message })
    })
    return () => controller.abort()
  }, [path, key])
  if (result?.key === key || (keepPrevious && result?.path === path && result?.data)) return result
  return { loading: Boolean(path) }
}

export function query(values) {
  return new URLSearchParams(Object.entries(values).filter(([,v]) => v !== '' && v != null)).toString()
}
