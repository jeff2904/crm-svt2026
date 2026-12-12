import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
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
  createRoot(rootElement).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  )
}

void boot()
