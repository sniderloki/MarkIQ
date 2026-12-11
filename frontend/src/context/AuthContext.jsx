import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { apiRequest, clearAccessToken, getAccessToken, saveAccessToken } from '../services/api'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [organization, setOrganization] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    if (!getAccessToken()) { setLoading(false); return }
    apiRequest('/api/auth/me')
      .then(data => { if (active) { setUser(data); setOrganization(data.organization || null) } })
      .catch(() => clearAccessToken())
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  async function login(credentials, remember = true) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST', body: JSON.stringify(credentials),
    })
    saveAccessToken(data.access_token, remember)
    setUser(data.user); setOrganization(data.organization)
    return data
  }
  async function register(details) {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST', body: JSON.stringify(details),
    })
    saveAccessToken(data.access_token, true)
    setUser(data.user); setOrganization(data.organization)
    return data
  }
  function logout() {
    clearAccessToken(); setUser(null); setOrganization(null)
  }
  const value = useMemo(() => ({ user, organization, loading, login, register, logout }),
    [user, organization, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
