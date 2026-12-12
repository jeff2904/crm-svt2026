import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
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
  await sleep(800)
  const metrics = await s.evaluate(`(() => {
    const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
    const r = sheet.getBoundingClientRect();
    return { width: r.width, height: r.height, scrollHeight: sheet.scrollHeight, clientHeight: sheet.clientHeight };
  })()`)
  console.log('letter sheet metrics', JSON.stringify(metrics))
  await s.screenshot('screens/80-print-dialog-letter-final.png')
  await s.clickText('Tiketera 58 mm')
  await sleep(600)
  const thermal = await s.evaluate(`(() => {
    const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
    const r = sheet.getBoundingClientRect();
    return { width: r.width, height: r.height, scrollHeight: sheet.scrollHeight };
  })()`)
  console.log('58 sheet metrics', JSON.stringify(thermal))
  await s.screenshot('screens/81-print-dialog-58-final.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
} finally {
  s.close()
  process.exit(0)
}
