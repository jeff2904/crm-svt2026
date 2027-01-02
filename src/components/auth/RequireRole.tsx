import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../../providers/AuthProvider'

export function RequireRole({ role, children }: { role: 'admin'; children: ReactNode }) {
  const { role: currentRole } = useAuth()
  const location = useLocation()
  if (currentRole !== role) {
    return <Navigate to="/" replace state={{ from: location.pathname + location.search, denied: true }} />
  }
  return <>{children}</>
}
