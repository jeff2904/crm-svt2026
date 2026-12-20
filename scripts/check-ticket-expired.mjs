import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1400, 1100)
  await s.goto('http://127.0.0.1:4179/t/EXPTEST')
  await sleep(1500)
  const body = await s.text('body')
  console.log('abandoned', body.includes('Producto declarado en abandono'), 'pdfBtn', body.includes('Descargar PDF de abandono'), 'legal', body.includes('abandono'))
  await s.screenshot('docs/screens/127-ticket-abandoned.png')
  console.log('errors', await s.consoleErrors())
} finally { s.close(); process.exit(0) }
