import { createContext, useCallback, useContext, useMemo } from 'react'
import useApi from '../services/useApi'

const WorkspaceContext = createContext(null)

export function WorkspaceProvider({ children }) {
  const settings = useApi('/api/settings')
  const workspaces = useApi('/api/workspaces')

  const reloadWorkspace = useCallback(
    () => Promise.all([settings.reload(), workspaces.reload()]),
    [settings.reload, workspaces.reload],
  )

  const value = useMemo(
    () => ({ settings, workspaces, reloadWorkspace }),
    [settings, workspaces, reloadWorkspace],
  )
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return value
}
