import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from './api'

export default function useApi(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    try { setData(await apiRequest(path)); setError('') } catch (e) { setError(e.message) } finally { setLoading(false) }
  }, [path])
  useEffect(() => { reload() }, [reload])
  return { data, error, loading, reload, setData }
}
