import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(900)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await sleep(800)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(700)
  }
  const id = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result.find((o) => o.batchCode)?.id);
    };
  }))()`)
  await s.goto('http://127.0.0.1:5179/#/ordenes/' + id)
  await s.waitFor(`document.body.innerText.includes('Otros equipos del lote')`, 15000)
  console.log('batch card: true')
  console.log('batch code:', await s.evaluate(`(document.body.innerText.match(/LOTE-[0-9]{8}-[A-Z0-9]{4}/) || [])[0]`))
  await s.screenshot('docs/screens/112-batch-order-detail.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1200))
} finally {
  s.close()
  process.exit(0)
}
