const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const KEY = 'markiq_session'

export const session = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY)) || JSON.parse(sessionStorage.getItem(KEY)) } catch { return null } },
  set: (value, remember = true) => {
    const storage = remember ? localStorage : sessionStorage
    const other = remember ? sessionStorage : localStorage
    other.removeItem(KEY)
    storage.setItem(KEY, JSON.stringify(value))
  },
  clear: () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY) },
}

export async function apiRequest(path, { body, method, headers, ...options } = {}) {
  const currentSession = session.get()
  const token = currentSession?.access_token
  const organizationId = currentSession?.organization?.id
  const isForm = body instanceof FormData
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: {
        ...(body === undefined || isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(organizationId != null ? { 'X-Organization-Id': String(organizationId) } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      ...options,
    })
  } catch (cause) {
    const detail = cause instanceof Error && cause.message ? ` (${cause.message})` : ''
    const error = new Error(`Network request failed for ${path} at ${API_BASE_URL}${detail}`)
    error.name = 'ApiNetworkError'
    error.code = 'NETWORK'
    error.path = path
    throw error
  }
  if (response.status === 401 && token) { session.clear(); window.location.assign('/login') }
  if (!response.ok) {
    let msg = `Request failed (${response.status})`
    try {
      const data = await response.json()
      msg = Array.isArray(data.detail) ? data.detail.map(d => d.msg).join(', ') : data.detail || msg
    } catch { /* not JSON */ }
    const error = new Error(msg)
    error.path = path
    error.status = response.status
    throw error
  }
  return response.status === 204 ? null : response.json()
}

export { API_BASE_URL }
