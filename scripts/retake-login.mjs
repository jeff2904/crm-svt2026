import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.evaluate(`document.querySelector('button[title="Cerrar sesión"]')?.click()`)
  await sleep(1200)
  console.log('url', await s.evaluate(`location.hash`))
  console.log('has login', await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`))
  console.log('body start', (await s.text('body')).slice(0, 300))
  await s.screenshot('docs/screens/104-auth-login.png')
  console.log('errors', await s.consoleErrors())
} finally {
  s.close()
  process.exit(0)
}
