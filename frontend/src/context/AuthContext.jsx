import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { apiRequest, session } from '../services/api'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [organization, setOrganization] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    if (!session.get()?.access_token) { setLoading(false); return }
    apiRequest('/api/auth/me')
      .then(data => { if (active) { setUser(data); setOrganization(data.organization || null) } })
      .catch(() => session.clear())
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  async function login(credentials, remember = true) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST', body: credentials,
    })
    session.set(data, remember)
    setUser(data.user); setOrganization(data.organization)
    return data
  }
  async function register(details) {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST', body: details,
    })
    session.set(data, true)
    setUser(data.user); setOrganization(data.organization)
    return data
  }
  function switchWorkspace(nextOrganization) {
    session.updateOrganization(nextOrganization)
    setOrganization(nextOrganization)
  }
  function logout() {
    session.clear(); setUser(null); setOrganization(null)
  }
  const value = useMemo(() => ({ user, organization, loading, login, register, logout, switchWorkspace }),
    [user, organization, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
