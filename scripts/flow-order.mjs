import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await s.waitFor(`document.body.innerText.includes('FG-2026-0001')`, 15000)
  await s.screenshot('screens/08-ordenes-lista.png')
  console.log('orders loaded')

  console.log('open order', await s.click('[data-order-id]'))
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await sleep(700)
  await s.screenshot('screens/09-orden-detalle.png')
  console.log('detail loaded')

  console.log('open ticket', await s.clickText('Ticket'))
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await sleep(1000)
  await s.screenshot('screens/10-print-dialog-80.png')
  console.log('print dialog open')

  console.log('58', await s.clickText('Tiketera 58 mm'))
  await sleep(700)
  await s.screenshot('screens/11-print-preview-58.png')

  console.log('letter', await s.clickText('Tamaño Carta'))
  await sleep(700)
  await s.screenshot('screens/12-print-preview-letter.png')

  console.log('Errors:', await s.consoleErrors())
} catch (error) {
  console.error('FLOW ERROR:', error.message)
  console.log((await s.text('body')).slice(-1000))
  await s.screenshot('screens/98-order-error.png')
} finally {
  s.close()
}

