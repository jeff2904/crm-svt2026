import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../providers/AuthProvider'
import { AuthSplash } from './AuthLayout'
import { LockScreen } from './LockScreen'

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <AuthSplash />
  if (status === 'setup') return <Navigate to="/setup" replace />
  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (status === 'cloud') {
    return <Navigate to="/acceso" replace state={{ from: location.pathname + location.search }} />
  }
  return (
    <>
      <Outlet />
      {status === 'locked' && <LockScreen />}
    </>
  )
}
