import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom'
import App from './App'
import SeguimientoPage from './pages/SeguimientoPage'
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

  const shortMatch = window.location.pathname.match(/^\/s\/([A-Z0-9]{6,12})\/?$/i)
  if (shortMatch) {
    const code = shortMatch[1].toUpperCase()
    createRoot(rootElement).render(
      <StrictMode>
        <SettingsProvider>
          <SeasonalThemeProvider>
            <MemoryRouter initialEntries={[`/s/${code}?short=1`]}>
              <Routes>
                <Route path="/s/:token" element={<SeguimientoPage />} />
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
