import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1200, 850)
  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(1200)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  }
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
  await s.evaluate(`window.__printed = false; window.print = () => { window.__printed = true };`)
  await s.clickText('Ticket')
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await s.clickText('Imprimir')
  await sleep(900)
  console.log('printed:', await s.evaluate(`window.__printed`))
  console.log('title while printing:', await s.evaluate(`document.title`))
  await s.evaluate(`window.dispatchEvent(new Event('afterprint'))`)
  await sleep(400)
  console.log('title restored:', await s.evaluate(`document.title`))
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-800))
} finally {
  s.close()
  process.exit(0)
}
