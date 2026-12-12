import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()

async function setNth(index, value) {
  return s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    const el = [...dialog.querySelectorAll('input')][${index}];
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  })()`)
}

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)

  await s.fillByPlaceholder('Ej. 73819204, 20610365885, María o 923…', 'María')
  await sleep(700)
  console.log('select client', await s.clickText('María Fernanda Ríos'))
  await sleep(500)
  await s.screenshot('screens/42-eg-client-selected.png')
  console.log('continuar1', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Código QR del activo')`, 12000)

  console.log('EG card', await s.clickText('En garantía'))
  await sleep(500)
  await s.screenshot('screens/43-eg-step2.png')
  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Monitor')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'Philips')
  await s.fillByPlaceholder('Ej. 43S6500', '243V7QDSB')
  await s.fillByPlaceholder('Serie del fabricante', 'PH-243-7712')
  console.log('continuar2', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Checklist estético')`, 12000)

  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'No enciende. El cliente indica que dejó de funcionar de un día para otro.',
  )
  await s.fillByPlaceholder('Ej. Tottus', 'Tottus')
  await s.fillByPlaceholder('B001-012345', 'B001-045678')
  console.log(
    'purchase date',
    await s.evaluate(`(() => {
      const el = document.querySelector('input[type="date"]');
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '2026-11-20');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`),
  )
  await sleep(300)
  await s.screenshot('screens/44-eg-step3.png')
  console.log('continuar3', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 12000)
  await s.screenshot('screens/45-eg-review.png')

  await s.click('[role="checkbox"]')
  await s.evaluate(`document.querySelector('canvas')?.scrollIntoView({ block: 'center', behavior: 'instant' })`)
  await sleep(700)
  const rect = await s.evaluate(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  if (rect && rect.y > 0 && rect.y < 1000) {
    await s.drag({ x: rect.x + 90, y: rect.y + 110 }, { x: rect.x + rect.w - 120, y: rect.y + 75 }, 20)
    await sleep(400)
  }
  await s.clickText('Usar firma')
  await sleep(500)
  console.log('confirm', await s.clickText('Confirmar recepción'))
  await s.waitFor(`document.body.innerText.includes('Recepción registrada')`, 15000)
  await sleep(900)
  await s.screenshot('screens/46-eg-success.png')

  console.log('ticket', await s.clickText('Imprimir ticket'))
  await sleep(1200)
  await s.screenshot('screens/47-eg-ticket-80.png')
  await s.clickText('Tamaño Carta')
  await sleep(700)
  await s.screenshot('screens/48-eg-ticket-letter.png')
  await s.clickText('Cerrar')
  await sleep(500)

  console.log('view order', await s.clickText('Ver orden'))
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await sleep(700)
  await s.screenshot('screens/49-eg-order.png')

  console.log('liquidation', await s.clickText('Registrar'))
  await s.waitFor(`document.body.innerText.includes('Liquidación de garantía')`, 8000)
  await sleep(400)
  await setNth(0, '90')
  await setNth(1, 'Tottus')
  await setNth(2, 'CASO-2026-118')
  await s.screenshot('screens/50-eg-liquidation.png')
  await s.clickText('Registrar ingreso')
  await sleep(1200)
  await s.screenshot('screens/51-eg-liquidated.png')

  console.log('listo', await s.clickText('Listo'))
  await sleep(1000)
  console.log('deliver', await s.clickText('Entregar equipo'))
  await s.waitFor(`Boolean(document.querySelector('[role="dialog"]'))`, 8000)
  await sleep(500)
  await s.clickText('Confirmar entrega')
  await sleep(2200)
  await s.clickText('Tamaño Carta')
  await sleep(800)
  await s.screenshot('screens/52-eg-acta.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1500))
  await s.screenshot('screens/93-eg-error.png')
} finally {
  s.close()
}
