import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:4179/s/TESTCODE')
  await sleep(1600)
  const body = await s.text('body')
  console.log('has folio', body.includes('FG-2026-0005'), 'has progress', body.includes('PROGRESO'), 'has history', body.includes('Historial'), 'has whatsapp', body.includes('WhatsApp'))
  console.log(body.slice(0, 700).replace(/\n+/g, ' | '))
  await s.screenshot('docs/screens/125-short-react-page.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
