import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(800)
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
  const id = await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); const orders = await db.db.orders.toArray(); return orders.find(x => !x.deleted)?.id })()`)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes/' + id)
  await sleep(1000)
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Habilitar entrega excepcional'))?.click()`)
  await sleep(600)
  await s.fillByPlaceholder('Ej. El cliente se presentó fuera de plazo y se acordó la entrega.', 'Cliente se presentó después del plazo')
  await s.evaluate(`Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.trim() === 'Habilitar entrega').at(-1)?.click()`)
  await sleep(1200)
  console.log('unlocked', await s.evaluate(`document.body.innerText.includes('Entrega excepcional habilitada')`))
  console.log('exception button', await s.evaluate(`document.body.innerText.includes('Entregar equipo (excepcional)')`))
  await s.screenshot('docs/screens/128-abandonment-unlock.png')
  console.log('errors', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-500)) } finally { s.close(); process.exit(0) }
