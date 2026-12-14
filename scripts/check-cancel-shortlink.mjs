import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1200)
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
  const data = await s.evaluate(`(async () => {
    const db = await import('/src/lib/db.ts');
    const orders = await db.db.orders.toArray();
    const target = orders.find((o) => o.status === 'recibido' && !o.deleted);
    await db.patchSettings((d) => { d.integrations.shortLinkBase = 'https://svt.pe'; });
    await new Promise((r) => setTimeout(r, 700));
    const links = await import('/src/lib/links.ts');
    const fresh = await db.db.orders.get(target.id);
    return { id: target.id, folio: target.folio, code: target.publicCode, shortUrl: links.trackingUrlForOrder(fresh) };
  })()`)
  console.log(JSON.stringify(data))
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes/' + data.id)
  await sleep(1200)
  console.log('cancel button:', await s.evaluate(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('Cancelar servicio'))`))
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Cancelar servicio'))?.click()`)
  await sleep(400)
  console.log('modal:', await s.evaluate(`document.body.innerText.includes('Motivo de la cancelación')`))
  await s.fillByPlaceholder('Ej. El cliente decide no continuar con la reparación.', 'El cliente ya no desea el servicio')
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Confirmar cancelación'))?.click()`)
  await sleep(900)
  console.log('cancelled:', await s.evaluate(`document.body.innerText.includes('Servicio cancelado')`))
  console.log('constancia:', await s.evaluate(`Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('Constancia'))`))
  await s.screenshot('docs/screens/123-cancel-order.png')
  await s.evaluate(`(async () => {
    const db = await import('/src/lib/db.ts');
    await db.patchSettings((d) => { d.integrations.shortLinkBase = ''; });
    const o = await db.db.orders.get('${data.id}');
    await db.db.orders.put({ ...o, status: 'recibido', cancelledAt: undefined, cancelReason: undefined, cancelledBy: undefined, closedAt: undefined });
  })()`)
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-1200)) } finally { s.close(); process.exit(0) }
