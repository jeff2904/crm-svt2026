import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom'
import App from './App'
import SeguimientoPage from './pages/SeguimientoPage'
import TicketPublicPage from './pages/TicketPublicPage'
import { SettingsProvider } from './providers/SettingsProvider'
import { SeasonalThemeProvider } from './providers/SeasonalThemeProvider'
import './index.css'
import { ensureDatabase } from './lib/db'

async function boot() {
  try {
    await ensureDatabase()
  } catch (error) {
    console.error('No se pudo abrir la base local', error)
  }
  const rootElement = document.getElementById('root')
  if (!rootElement) throw new Error('No se encontró el contenedor #root')

  const publicMatch = window.location.pathname.match(/^\/(s|t)\/([A-Z0-9]{6,12})\/?$/i)
  if (publicMatch) {
    const mode = publicMatch[1].toLowerCase()
    const code = publicMatch[2].toUpperCase()
    const initialEntry = mode === 's' ? `/s/${code}?short=1` : `/t/${code}`
    createRoot(rootElement).render(
      <StrictMode>
        <SettingsProvider>
          <SeasonalThemeProvider>
            <MemoryRouter initialEntries={[initialEntry]}>
              <Routes>
                <Route path="/s/:token" element={<SeguimientoPage />} />
                <Route path="/t/:token" element={<TicketPublicPage />} />
              </Routes>
            </MemoryRouter>
          </SeasonalThemeProvider>
        </SettingsProvider>
      </StrictMode>,
    )
    return
  }

  createRoot(rootElement).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  )
}

void boot()
