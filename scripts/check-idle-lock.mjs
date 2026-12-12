import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'NuevaClave456')
    await s.clickText('Iniciar sesión')
    await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  }
  await s.evaluate(`localStorage.setItem('svt.auth.lastActivity', String(Date.now() - 16 * 60 * 1000))`)
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  console.log('idle lock after reload:', await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`))
  await s.fillByPlaceholder('Tu contraseña', 'NuevaClave456')
  await s.clickText('Desbloquear')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('idle unlock: true')
  await s.goto('http://127.0.0.1:5179/#/ajustes?tab=security')
  await s.waitFor(`document.body.innerText.includes('Bloqueo por inactividad')`, 15000)
  console.log('security tab: true')
  await s.screenshot('docs/screens/106-auth-security-settings.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
