import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:4173/#/')
  await s.send('Page.reload', { ignoreCache: true })
  await s.waitFor(`document.body.innerText.includes('Crea la cuenta del taller')`, 20000)
  await s.fillByPlaceholder('Ej. Ricardo Palma', 'Prueba PWA')
  await s.fillByPlaceholder('admin@taller.com', 'pwa@servitec.test')
  await s.fillByPlaceholder('Mínimo 8 caracteres', 'PwaClave2026')
  await s.fillByPlaceholder('Repite la contraseña', 'PwaClave2026')
  await s.clickText('Crear cuenta segura')
  await s.waitFor(`document.body.innerText.includes('Guarda tu código de recuperación')`, 25000)
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  await s.clickText('Entrar al sistema')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('setup/login production: true')
  const sw = await s.evaluate(`(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { active: Boolean(reg.active), controller: Boolean(navigator.serviceWorker.controller) };
  })()`)
  console.log('service worker:', sw)
  await s.send('Network.enable')
  await s.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
    connectionType: 'none',
  })
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(3000)
  console.log('offline dashboard:', await s.evaluate(`document.body.innerText.includes('Nueva recepción')`))
  console.log('offline login screen:', await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`))
  await s.screenshot('docs/screens/109-auth-pwa-offline.png')
  await s.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
    connectionType: 'wifi',
  })
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1200))
} finally {
  s.close()
  process.exit(0)
}
