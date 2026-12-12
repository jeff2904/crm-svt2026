import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)

  await s.goto('http://127.0.0.1:5179/#/reportes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await s.waitFor(`document.body.innerText.includes('Ingresos reconocidos')`, 15000)
  await sleep(600)
  await s.screenshot('screens/22-reportes.png')
  console.log('report text sample:', (await s.text('body')).match(/Utilidad neta[\\s\\S]{0,120}/)?.[0])

  await s.goto('http://127.0.0.1:5179/#/caja')
  await sleep(1200)
  await s.screenshot('screens/23-caja.png')

  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(1200)
  await s.screenshot('screens/24-dashboard-filled.png')

  await s.setViewport(390, 844, true)
  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(1200)
  await s.screenshot('screens/25-mobile-dashboard.png')

  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await sleep(1000)
  await s.screenshot('screens/26-mobile-recepcion.png')

  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await sleep(1000)
  await s.screenshot('screens/27-mobile-ordenes.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
  await s.screenshot('screens/96-capture-error.png')
} finally {
  s.close()
}
