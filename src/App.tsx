import { Component, useEffect, type ReactNode } from 'react'
import { Route, Routes, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, RefreshCw, SearchX } from 'lucide-react'
import { ToastProvider } from './components/ui/Toast'
import { ConfirmProvider } from './components/ui/Modal'
import { SettingsProvider } from './providers/SettingsProvider'
import { SeasonalThemeProvider } from './providers/SeasonalThemeProvider'
import { AuthProvider, useAuth } from './providers/AuthProvider'
import { SyncProvider } from './providers/SyncProvider'
import { PrintProvider } from './providers/PrintProvider'
import { AppShell } from './components/layout/AppShell'
import { RequireAuth } from './components/auth/RequireAuth'
import LoginPage from './pages/auth/LoginPage'
import SetupPage from './pages/auth/SetupPage'
import RecoveryPage from './pages/auth/RecoveryPage'
import CloudAccessPage from './pages/auth/CloudAccessPage'
import { RequireRole } from './components/auth/RequireRole'
import DashboardPage from './pages/DashboardPage'
import TechnicianDashboardPage from './pages/TechnicianDashboardPage'
import RecepcionPage from './pages/recepcion/RecepcionPage'
import OrdenesPage from './pages/OrdenesPage'
import OrdenDetallePage from './pages/OrdenDetallePage'
import ClientesPage from './pages/ClientesPage'
import ClienteDetallePage from './pages/ClienteDetallePage'
import VentasPage from './pages/VentasPage'
import InventarioPage from './pages/InventarioPage'
import CajaPage from './pages/CajaPage'
import ReportesPage from './pages/ReportesPage'
import SettingsPage from './pages/SettingsPage'
import SeguimientoPage from './pages/SeguimientoPage'
import TicketPublicPage from './pages/TicketPublicPage'
import EquipoPage from './pages/EquipoPage'
import InformesPage from './pages/InformesPage'
import InformeTecnicoPage from './pages/InformeTecnicoPage'
import { Button } from './components/ui/Button'
import { PwaUpdatePrompt } from './components/ui/PwaUpdatePrompt'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <SearchX className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-[22px] font-extrabold text-ink">Algo salió mal</h1>
            <p className="mt-1 max-w-sm text-[13px] text-muted">
              Se produjo un error inesperado en la interfaz. Tus datos locales siguen guardados.
            </p>
            <pre className="mt-2 max-h-24 max-w-md overflow-auto rounded-lg bg-surface p-2 text-left text-[10px] text-faint">
              {this.state.error.message}
            </pre>
          </div>
          <Button leftIcon={RefreshCw} onClick={() => window.location.reload()}>
            Recargar aplicación
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}

function NotFoundPage() {
  const navigate = useNavigate()
  useEffect(() => {
    document.title = 'Página no encontrada'
  }, [])
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-soft text-brand">
        <SearchX className="h-7 w-7" />
      </div>
      <div>
        <p className="font-mono text-[12px] font-bold text-faint">ERROR 404</p>
        <h1 className="mt-1 font-display text-[26px] font-extrabold text-ink">Página no encontrada</h1>
        <p className="mt-1 max-w-sm text-[13px] text-muted">
          El enlace no existe o fue movido. Vuelve al panel del taller para continuar.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button leftIcon={ArrowLeft} onClick={() => navigate('/')}>
          Ir al panel
        </Button>
        <Link
          to="/recepcion"
          className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
        >
          Nueva recepción
        </Link>
      </div>
    </div>
  )
}

function HomePage() {
  const { role } = useAuth()
  return role === 'technician' ? <TechnicianDashboardPage /> : <DashboardPage />
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <ConfirmProvider>
          <SettingsProvider>
            <SeasonalThemeProvider>
              <AuthProvider>
                <SyncProvider>
                  <PrintProvider>
                    <Routes>
                    <Route path="/s/:token" element={<SeguimientoPage />} />
                    <Route path="/t/:token" element={<TicketPublicPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/setup" element={<SetupPage />} />
                    <Route path="/recuperar" element={<RecoveryPage />} />
                    <Route path="/acceso" element={<CloudAccessPage />} />
                    <Route element={<RequireAuth />}>
                      <Route element={<AppShell />}>
                        <Route index element={<HomePage />} />
                        <Route path="recepcion" element={<RecepcionPage />} />
                        <Route path="ordenes" element={<OrdenesPage />} />
                        <Route path="ordenes/:id" element={<OrdenDetallePage />} />
                        <Route path="informes" element={<InformesPage />} />
                        <Route path="informes/:id" element={<InformeTecnicoPage />} />
                        <Route path="clientes" element={<ClientesPage />} />
                        <Route path="clientes/:id" element={<ClienteDetallePage />} />
                        <Route path="ventas" element={<RequireRole role="admin"><VentasPage /></RequireRole>} />
                        <Route path="inventario" element={<RequireRole role="admin"><InventarioPage /></RequireRole>} />
                        <Route path="caja" element={<RequireRole role="admin"><CajaPage /></RequireRole>} />
                        <Route path="reportes" element={<RequireRole role="admin"><ReportesPage /></RequireRole>} />
                        <Route path="ajustes" element={<RequireRole role="admin"><SettingsPage /></RequireRole>} />
                        <Route path="e/:code" element={<EquipoPage />} />
                      </Route>
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                  <PwaUpdatePrompt />
                </PrintProvider>
              </SyncProvider>
              </AuthProvider>
            </SeasonalThemeProvider>
          </SettingsProvider>
        </ConfirmProvider>
      </ToastProvider>
    </ErrorBoundary>
  )
}
