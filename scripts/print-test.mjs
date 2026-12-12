import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()

async function cloneSheetToPrintRoot() {
  return s.evaluate(`(() => {
    const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
    if (!sheet) return false;
    const root = document.getElementById('print-root');
    root.innerHTML = sheet.outerHTML;
    return true;
  })()`)
}

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  const orderId = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result.find((o) => o.type === 'FG' && o.status === 'entregado').id);
    };
  }))()`)
  await s.goto('http://127.0.0.1:5179/#/ordenes/' + orderId)
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await s.clickText('Ticket')
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await s.clickText('Tamaño Carta')
  await sleep(700)
  console.log('clone letter', await cloneSheetToPrintRoot())
  await s.send('Emulation.setEmulatedMedia', { media: 'print' })
  await s.setViewport(816, 1056)
  await sleep(700)
  await s.screenshot('screens/72-print-letter.png', { full: true })

  await s.send('Emulation.setEmulatedMedia', { media: 'screen' })
  await s.setViewport(1440, 1050)
  await s.evaluate(`document.getElementById('print-root').innerHTML = ''`)
  await s.clickText('Tiketera 80 mm')
  await sleep(500)
  console.log('clone 80', await cloneSheetToPrintRoot())
  await s.send('Emulation.setEmulatedMedia', { media: 'print' })
  await s.setViewport(302, 1100)
  await sleep(700)
  await s.screenshot('screens/73-print-80.png', { full: true })

  await s.send('Emulation.setEmulatedMedia', { media: 'screen' })
  await s.evaluate(`document.getElementById('print-root').innerHTML = ''`)
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  await s.screenshot('screens/89-print-error.png')
} finally {
  s.close()
}
