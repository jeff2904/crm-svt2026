import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1000)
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
  const id = await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); const o = (await db.db.orders.toArray()).find((x) => x.status === 'recibido' && !x.deleted); return o.id })()`)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes/' + id)
  await sleep(1000)
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Cancelar servicio'))?.click()`)
  await sleep(300)
  await s.fillByPlaceholder('Ej. El cliente decide no continuar con la reparación.', 'Cliente desiste del servicio')
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Confirmar cancelación'))?.click()`)
  await sleep(800)
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Constancia'))?.click()`)
  await sleep(1000)
  console.log('constancia modal:', await s.evaluate(`document.body.innerText.includes('Constancia de cancelación de servicio')`))
  await s.screenshot('docs/screens/124-cancel-constancia.png')
  await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); const o = await db.db.orders.get('${id}'); await db.db.orders.put({ ...o, status: 'recibido', cancelledAt: undefined, cancelReason: undefined, cancelledBy: undefined, closedAt: undefined, deliveredAt: undefined }); })()`)
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
