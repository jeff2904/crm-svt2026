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
  await s.clickText('Acta')
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await s.clickText('Tamaño Carta')
  await sleep(700)
  const text = await s.evaluate(`document.querySelector('[role="dialog"] .svt-print-sheet').innerText`)
  console.log('work in acta:', text.includes('Se reemplazó la fuente de poder'))
  console.log('tech in acta:', text.includes('Frankie'))
  console.log('qrs in acta:', await s.evaluate(`[...document.querySelectorAll('[role="dialog"] .svt-print-sheet svg')].filter((el) => Number(el.getAttribute('width')) > 30).length`))
  await s.screenshot('docs/screens/97-acta-work-letter.png')
} catch (e) {
  console.error('ERR', e.message)
} finally {
  s.close()
  process.exit(0)
}
