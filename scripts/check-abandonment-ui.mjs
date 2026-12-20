import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1200)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1200)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseÃ±a', 'OtraVez123')
    await s.clickText('Iniciar sesiÃ³n')
    await sleep(1000)
  }
  if (await s.evaluate(`document.body.innerText.includes('SesiÃ³n bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseÃ±a', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(900)
  }
  const id = await s.evaluate(`(async () => {
    const db = await import('/src/lib/db.ts');
    const orders = await db.db.orders.toArray();
    const o = orders.find((x) => !x.deleted);
    const old = new Date(Date.now() - 40 * 86400000).toISOString();
    await db.db.orders.put({ ...o, status: 'listo', createdAt: old, deliveredAt: undefined, statusSince: old, ticketExpiresAt: old, deliveryUnlockedAt: undefined, deliveryUnlockedBy: undefined, deliveryUnlockReason: undefined });
    return o.id;
  })()`)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes/' + id)
  await sleep(1300)
  console.log('abandoned banner', await s.evaluate(`document.body.innerText.includes('Producto declarado en abandono')`))
  console.log('unlock button', await s.evaluate(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('Habilitar entrega excepcional'))`))
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Habilitar entrega excepcional'))?.click()`)
  await sleep(400)
  console.log('modal', await s.evaluate(`document.body.innerText.includes('Motivo de la excepciÃ³n')`))
  await s.fillByPlaceholder('Ej. El cliente se presentÃ³ fuera de plazo y se acordÃ³ la entrega.', 'Cliente se presentÃ³ despuÃ©s del plazo')
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Habilitar entrega'))?.click()`)
  await sleep(900)
  console.log('unlocked text', await s.evaluate(`document.body.innerText.includes('Entrega excepcional habilitada')`))
  console.log('delivery exception', await s.evaluate(`document.body.innerText.includes('Entregar equipo (excepcional)')`))
  await s.screenshot('docs/screens/128-abandonment-unlock.png')
  console.log('errors', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(0, 500)) } finally { s.close(); process.exit(0) }

