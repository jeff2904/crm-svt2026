import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await sleep(1200)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
    await s.goto('http://127.0.0.1:5179/#/recepcion')
    await sleep(800)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)
  }
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)

  await s.evaluate(`(() => {
    const sel = document.querySelector('select');
    if (sel) { sel.value = 'CE'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  })()`)
  await s.fillByPlaceholder('Ej. María Fernanda Ríos', 'Cliente Lote Prueba')
  await s.evaluate(`(() => {
    const input = [...document.querySelectorAll('input')].find((i) => i.placeholder === 'Número');
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '123456789');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  })()`)
  await s.fillByPlaceholder('923835011', '999111333')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Datos del equipo')`, 12000)

  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Televisor')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'LG')
  await s.fillByPlaceholder('Ej. 43S6500', '55UP7750')
  await s.clickText('Agregar equipo')
  await sleep(500)
  await s.clickText('En garantía')
  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Laptop')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'Lenovo')
  await s.fillByPlaceholder('Ej. 43S6500', 'IdeaPad 3')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Falla reportada')`, 12000)

  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'No enciende y tiene la pantalla rota.',
  )
  await s.fillByPlaceholder('Ej. Tottus', 'Falabella')
  await s.fillByPlaceholder('B001-012345', 'B001-123456')
  await s.evaluate(`(() => {
    const input = document.querySelector('input[type="date"]');
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '2026-01-15');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  })()`)

  await s.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').includes('#1'));
    button?.click();
  })()`)
  await sleep(400)
  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'Se ve la imagen pero no tiene sonido.',
  )
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 15000)
  console.log('batch bar review:', await s.evaluate(`document.body.innerText.includes('Equipos de esta recepción')`))
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(300)
  await s.clickText('Confirmar 2 recepciones')
  await s.waitFor(`document.body.innerText.includes('2 recepciones registradas')`, 20000)
  console.log('batch success: true')
  console.log('batch code shown:', await s.evaluate(`document.body.innerText.includes('LOTE-')`))
  await s.screenshot('docs/screens/111-batch-success.png')

  const data = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => {
        const rows = all.result.filter((o) => o.batchCode);
        const batch = rows[0]?.batchCode;
        resolve(rows.filter((o) => o.batchCode === batch).map((o) => ({ folio: o.folio, type: o.type, equipmentCode: o.equipmentCode, batchCode: o.batchCode, batchIndex: o.batchIndex, batchSize: o.batchSize })));
      };
    };
  }))()`)
  console.log('orders:', data)
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1500))
} finally {
  s.close()
  process.exit(0)
}
