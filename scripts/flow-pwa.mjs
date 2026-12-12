import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.send('Network.enable')
  await s.goto('http://127.0.0.1:4173/#/')
  await s.waitFor(`document.body.innerText.includes('Panel del taller') || document.body.innerText.includes('PANEL DEL TALLER')`, 25000)
  await sleep(2500)
  const sw = await s.evaluate(`(async () => {
    if (!('serviceWorker' in navigator)) return { supported: false };
    const reg = await navigator.serviceWorker.ready;
    return { supported: true, scope: reg.scope, active: Boolean(reg.active), controller: Boolean(navigator.serviceWorker.controller) };
  })()`)
  console.log('service worker', JSON.stringify(sw))
  const manifest = await s.evaluate(`(async () => {
    const res = await fetch('/manifest.webmanifest');
    const data = await res.json();
    return { status: res.status, name: data.name, icons: data.icons.length };
  })()`)
  console.log('manifest', JSON.stringify(manifest))
  await s.screenshot('screens/78-pwa-online.png')

  console.log('offline...')
  await s.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
  await s.send('Page.reload', { ignoreCache: false })
  await sleep(2600)
  const offlineText = await s.text('body')
  console.log('offline loaded:', offlineText.includes('SERVITEC'), '| has panel:', offlineText.includes('PANEL DEL TALLER'))
  await s.screenshot('screens/79-pwa-offline.png')
  console.log('Errors:', await s.consoleErrors())
  await s.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(0, 500))
  await s.screenshot('screens/86-pwa-error.png')
} finally {
  s.close()
}
