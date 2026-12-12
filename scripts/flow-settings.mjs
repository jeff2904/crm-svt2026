import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ajustes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Identidad del negocio')`, 15000)
  await s.screenshot('screens/35-ajustes-negocio.png')

  console.log('brand tab', await s.clickText('Marca y tema'))
  await sleep(600)
  await s.screenshot('screens/36-ajustes-marca.png')
  console.log('light', await s.clickText('Claro'))
  await sleep(600)
  await s.screenshot('screens/37-ajustes-marca-light.png')

  console.log('operation tab', await s.clickText('Operación'))
  await sleep(500)
  await s.screenshot('screens/38-ajustes-operacion.png')

  console.log('docs tab', await s.clickText('Documentos'))
  await sleep(500)
  await s.screenshot('screens/39-ajustes-documentos.png')

  console.log('integrations tab', await s.clickText('Integraciones'))
  await sleep(500)
  await s.screenshot('screens/40-ajustes-integraciones.png')

  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(1200)
  await s.screenshot('screens/41-dashboard-light.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1500))
  await s.screenshot('screens/94-settings-error.png')
} finally {
  s.close()
}
