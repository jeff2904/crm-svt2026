import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  const id = await (async () => {
    await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
    await sleep(1000)
    if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
      await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
      await s.clickText('Iniciar sesión')
      await sleep(900)
    }
    if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
      await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
      await s.clickText('Desbloquear')
      await sleep(800)
    }
    return await s.evaluate(`(() => new Promise((resolve, reject) => {
      const req = indexedDB.open('servitec-rj');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const q = req.result.transaction('orders', 'readonly').objectStore('orders').getAll();
        q.onsuccess = () => resolve(q.result.find((o) => o.folio === 'EG-2026-0001')?.id);
        q.onerror = () => reject(q.error);
      };
    }))()`)
  })()
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes/' + id)
  await sleep(1400)
  console.log('banner before:', (await s.evaluate(`document.body.innerText.match(/Falta revisión[\\s\\S]{0,200}/)?.[0]`)) || 'none')
  console.log('review button:', await s.evaluate(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('Marcar revisado'))`))
  await s.screenshot('docs/screens/114-alert-order-detail.png')
  const before = await s.text('body')
  if (before.includes('Marcar revisado')) {
    await s.clickText('Marcar revisado')
    await sleep(1000)
  }
  const after = await s.text('body')
  console.log('banner after:', after.includes('Falta revisión') ? 'still visible' : 'cleared')
  console.log('status after:', await s.evaluate(`document.body.innerText.includes('Diagnóstico') ? 'diagnostico' : 'unknown'`))
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-1200)) } finally { s.close(); process.exit(0) }
