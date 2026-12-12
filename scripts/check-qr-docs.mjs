import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  const id = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result.find((o) => o.type === 'FG' && o.status === 'entregado').id);
    };
  }))()`)
  await s.goto('http://127.0.0.1:5179/#/ordenes/' + id)
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await s.clickText('Ticket')
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await s.clickText('Tamaño Carta')
  await sleep(700)
  const ticketQrs = await s.evaluate(`(() => {
    const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
    return [...sheet.querySelectorAll('svg')].filter((el) => Number(el.getAttribute('width')) > 30).length;
  })()`)
  console.log('ticket large svg count:', ticketQrs)
  await s.screenshot('docs/screens/88-ticket-one-qr.png')
  await s.clickText('Cerrar')
  await sleep(500)
  await s.clickText('Acta')
  await s.waitFor(`document.body.innerText.includes('Acta de entrega FG-2026-0001')`, 10000)
  await s.clickText('Tamaño Carta')
  await sleep(700)
  const actaQrs = await s.evaluate(`(() => {
    const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
    return [...sheet.querySelectorAll('svg')].filter((el) => Number(el.getAttribute('width')) > 30).length;
  })()`)
  console.log('acta large svg count:', actaQrs)
  await s.screenshot('docs/screens/89-acta-no-qr.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-800))
} finally {
  s.close()
  process.exit(0)
}
