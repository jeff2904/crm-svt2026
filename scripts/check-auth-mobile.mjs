import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  if (!(await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`))) {
    await s.evaluate(`document.querySelector('button[title="Cerrar sesión"]')?.click()`)
    await sleep(1000)
  }
  await s.setViewport(390, 844)
  await s.send('Page.reload', { ignoreCache: true })
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  await sleep(500)
  console.log('mobile login:', true)
  await s.screenshot('docs/screens/108-auth-login-mobile.png', { full: true })
  console.log('scroll width', await s.evaluate(`document.documentElement.scrollWidth + ' / ' + window.innerWidth`))
  console.log('errors', await s.consoleErrors())
} finally {
  s.close()
  process.exit(0)
}
