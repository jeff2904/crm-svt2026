import fs from 'node:fs'
import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  fs.rmSync('C:/Temp/svt-png', { recursive: true, force: true })
  fs.mkdirSync('C:/Temp/svt-png', { recursive: true })
  await s.setViewport(1440, 1050)
  await s.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: 'C:/Temp/svt-png' })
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
  await sleep(600)
  console.log(
    'sheets',
    await s.evaluate(`(() => [...document.querySelectorAll('.svt-print-sheet')].map((el) => {
      const r = el.getBoundingClientRect();
      const p = el.parentElement;
      return { w: r.width, h: r.height, x: r.x, y: r.y, parentStyle: p ? { position: getComputedStyle(p).position, left: getComputedStyle(p).left, opacity: getComputedStyle(p).opacity, transform: getComputedStyle(p).transform } : null };
    }))()`),
  )
  console.log('click png', await s.clickText('PNG'))
  await sleep(5000)
  console.log('toasts', await s.evaluate(`[...document.querySelectorAll('[role="status"]')].map((el) => el.innerText)`))
  console.log('errors', await s.consoleErrors())
  console.log('downloads', fs.readdirSync('C:/Temp/svt-png'))
  await s.screenshot('docs/screens/91-png-test.png')
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-800))
} finally {
  s.close()
  process.exit(0)
}
