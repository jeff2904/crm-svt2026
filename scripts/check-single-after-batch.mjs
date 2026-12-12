import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await sleep(800)
  if (await s.evaluate(`document.body.innerText.includes('recepciones registradas') || document.body.innerText.includes('Recepción registrada')`)) {
    await s.evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Nueva recepción');
      button?.click();
    })()`)
    await sleep(600)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(600)
  }
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)
  await s.evaluate(`(() => {
    const sel = document.querySelector('select');
    if (sel) { sel.value = 'CE'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  })()`)
  await s.fillByPlaceholder('Ej. María Fernanda Ríos', 'Cliente Single Prueba')
  await s.evaluate(`(() => {
    const input = [...document.querySelectorAll('input')].find((i) => i.placeholder === 'Número');
    if (input) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, '987654321'); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
  })()`)
  await s.fillByPlaceholder('923835011', '999111444')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Datos del equipo')`, 12000)
  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Monitor')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'AOC')
  await s.fillByPlaceholder('Ej. 43S6500', '24B2XH')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Falla reportada')`, 12000)
  await s.fillByPlaceholder('Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.', 'No da imagen.')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 15000)
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  await s.clickText('Confirmar recepción')
  await s.waitFor(`document.body.innerText.includes('Recepción registrada')`, 20000)
  console.log('single success: true')
  const count = await s.evaluate(`(() => new Promise((resolve, reject) => { const r = indexedDB.open('servitec-rj'); r.onerror=()=>reject(r.error); r.onsuccess=()=>{const db=r.result; const c=db.transaction('orders','readonly').objectStore('orders').count(); c.onsuccess=()=>resolve(c.result)} })())`)
  console.log('orders count:', count)
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
