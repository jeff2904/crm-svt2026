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

async function dialogButton(text) {
  return s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    const btn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent || '').trim().includes(${JSON.stringify(text)}));
    if (!btn) return false;
    btn.scrollIntoView({ block: 'center' });
    btn.click();
    return true;
  })()`)
}

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.click('[data-order-id]')
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)

  console.log('edit quote', await s.clickText('Editar'))
  await s.waitFor(`document.body.innerText.includes('Cotización y repuestos')`, 10000)
  await sleep(300)
  await s.clickText('Agregar repuesto o trabajo')
  await sleep(300)
  console.log('name', await setNth(0, 'Fuente de poder 32"'))
  console.log('qty', await setNth(1, '1'))
  console.log('cost', await setNth(2, '80'))
  console.log('price', await setNth(3, '120'))
  console.log('labor', await setNth(4, '30'))
  await sleep(400)
  await s.screenshot('screens/14-quote-filled.png')
  console.log('save+approve', await s.clickText('Guardar y aprobar'))
  await sleep(1500)
  console.log('quote saved', await s.evaluate(`document.body.innerText.includes('Reparación aprobada')`))
  await s.screenshot('screens/15-order-approved.png')

  console.log('open payment', await s.clickText('Registrar pago'))
  await s.waitFor(`Boolean(document.querySelector('[role="dialog"]'))`, 8000)
  await sleep(500)
  await s.screenshot('screens/16-payment-modal.png')
  console.log('pay', await s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const btn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Registrar pago');
    if (!btn) return false;
    btn.click();
    return true;
  })()`))
  await sleep(1200)
  console.log('dialog closed', await s.evaluate(`!document.querySelector('[role="dialog"]')`))
  await s.screenshot('screens/17-order-paid.png')

  console.log('mark listo', await s.clickText('Listo'))
  await sleep(1200)
  await s.screenshot('screens/18-order-ready.png')

  console.log('deliver', await s.clickText('Entregar equipo'))
  await s.waitFor(`document.body.innerText.includes('Entregar equipo') && Boolean(document.querySelector('[role="dialog"]'))`, 8000)
  await sleep(500)
  await s.screenshot('screens/19-delivery-modal.png')
  console.log('confirm delivery', await s.clickText('Confirmar entrega'))
  await sleep(2200)
  console.log('acta dialog', await s.evaluate(`document.body.innerText.includes('Acta de entrega FG-2026-0001') || document.body.innerText.includes('Tiketera 80 mm')`))
  await sleep(1000)
  await s.screenshot('screens/20-acta-dialog-80.png')
  console.log('select letter', await s.clickText('Tamaño Carta'))
  await sleep(800)
  await s.screenshot('screens/21-acta-letter.png')
  console.log('Errors:', await s.consoleErrors())
} catch (error) {
  console.error('FLOW ERROR:', error.message)
  console.log((await s.text('body')).slice(-1200))
  await s.screenshot('screens/97-flow-error.png')
} finally {
  s.close()
}
