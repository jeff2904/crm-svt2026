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

  const openAndClone = async (button, label) => {
    await s.clickText(button)
    await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
    await sleep(500)
    if (label) {
      await s.clickText(label)
      await sleep(500)
    }
    return s.evaluate(`(() => {
      const sheet = document.querySelector('[role="dialog"] .svt-print-sheet');
      if (!sheet) return false;
      document.getElementById('print-root').innerHTML = sheet.outerHTML;
      return true;
    })()`)
  }

  console.log('ticket clone', await openAndClone('Ticket', 'Tiketera 80 mm'))
  await s.send('Emulation.setEmulatedMedia', { media: 'print' })
  await s.setViewport(302, 1300)
  await sleep(600)
  await s.screenshot('docs/screens/73-print-80.png', { full: true })
  await s.send('Emulation.setEmulatedMedia', { media: 'screen' })
  await s.evaluate(`document.getElementById('print-root').innerHTML = ''`)
  await s.setViewport(1440, 1050)
  await sleep(400)
  await s.clickText('Cerrar')
  await sleep(600)

  console.log('acta clone', await openAndClone('Acta', 'Tiketera 80 mm'))
  await s.send('Emulation.setEmulatedMedia', { media: 'print' })
  await s.setViewport(302, 1300)
  await sleep(600)
  await s.screenshot('docs/screens/90-acta-80.png', { full: true })
  console.log('done')
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-600))
} finally {
  s.close()
  process.exit(0)
}
