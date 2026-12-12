import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/clientes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await s.waitFor(`document.body.innerText.includes('Clientes registrados')`, 15000)
  await s.screenshot('screens/58-clientes.png')
  console.log('open client', await s.clickText('María Fernanda Ríos'))
  await sleep(1200)
  await s.screenshot('screens/59-cliente-detalle.png')

  await s.goto('http://127.0.0.1:5179/#/e/EQ-2026-0002')
  await sleep(1200)
  await s.screenshot('screens/60-equipo.png')

  await s.goto('http://127.0.0.1:5179/#/inventario')
  await sleep(1200)
  await s.screenshot('screens/61-inventario.png')

  await s.goto('http://127.0.0.1:5179/#/ventas')
  await sleep(1200)
  await s.screenshot('screens/62-ventas.png')

  await s.goto('http://127.0.0.1:5179/#/caja')
  await sleep(1200)
  await s.screenshot('screens/63-caja-fixed.png')

  const token = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('orders', 'readonly');
      const all = tx.objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result[0].trackingToken);
    };
  }))()`)
  console.log('token', token)
  await s.goto(`http://127.0.0.1:5179/#/s/${token}`)
  await sleep(1200)
  await s.screenshot('screens/64-seguimiento.png')
  await s.setViewport(390, 844, true)
  await sleep(600)
  await s.screenshot('screens/65-seguimiento-mobile.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
  await s.screenshot('screens/91-page-error.png')
} finally {
  s.close()
}
