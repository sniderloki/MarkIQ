const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const KEY = 'markiq_session'

export const session = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } },
  set: s => localStorage.setItem(KEY, JSON.stringify(s)),
  clear: () => localStorage.removeItem(KEY),
}

export async function apiRequest(path, { body, method, headers, ...options } = {}) {
  const token = session.get()?.access_token
  const isForm = body instanceof FormData
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      ...options,
    })
  } catch {
    throw new Error('Can’t reach the MarkIQ server. Is the backend running on ' + API_BASE_URL + '?')
  }
  if (response.status === 401 && token) { session.clear(); window.location.assign('/login') }
  if (!response.ok) {
    let msg = `Request failed (${response.status})`
    try {
      const data = await response.json()
      msg = Array.isArray(data.detail) ? data.detail.map(d => d.msg).join(', ') : data.detail || msg
    } catch { /* not JSON */ }
    throw new Error(msg)
  }
  return response.status === 204 ? null : response.json()
}

export { API_BASE_URL }
