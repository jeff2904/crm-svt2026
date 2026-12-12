import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()

async function setDialogInput(index, value) {
  return s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    const el = [...dialog.querySelectorAll('input,textarea')][${index}];
    if (!el) return false;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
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
    btn.click();
    return true;
  })()`)
}

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/caja')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Caja diaria')`, 15000)

  console.log('open cash', await s.clickText('Abrir caja'))
  await s.waitFor(`document.body.innerText.includes('Fondo inicial para')`, 8000)
  await sleep(400)
  await setDialogInput(0, '50')
  await dialogButton('Abrir caja')
  await sleep(1200)
  console.log('opened', await s.evaluate(`document.body.innerText.includes('Caja abierta')`))
  await s.screenshot('screens/66-caja-open.png')

  console.log('movement', await s.clickText('Registrar movimiento'))
  await s.waitFor(`document.body.innerText.includes('Registrar movimiento') && Boolean(document.querySelector('[role="dialog"]'))`, 8000)
  await sleep(400)
  console.log('gasto tab', await dialogButton('Gasto'))
  await sleep(300)
  await setDialogInput(0, '20')
  await setDialogInput(1, 'Compra de cables y estaño')
  await s.screenshot('screens/67-cash-expense.png')
  await dialogButton('Registrar')
  await sleep(1200)
  await s.screenshot('screens/68-caja-expense-added.png')

  console.log('close cash', await s.clickText('Cerrar caja'))
  await s.waitFor(`document.body.innerText.includes('Efectivo contado')`, 8000)
  await sleep(400)
  const expected = await s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return dialog.querySelector('input')?.value || '0';
  })()`)
  console.log('counted default', expected)
  await setDialogInput(0, '250')
  await setDialogInput(1, 'Arqueo de prueba con diferencia')
  await s.screenshot('screens/69-cash-close.png')
  await dialogButton('Cerrar y arquear')
  await sleep(1400)
  await s.screenshot('screens/70-cash-closed.png')

  console.log('print close', await s.clickText('Cierre'))
  await sleep(1200)
  await s.clickText('Tamaño Carta')
  await sleep(700)
  await s.screenshot('screens/71-cash-close-letter.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1200))
  await s.screenshot('screens/90-cash-error.png')
} finally {
  s.close()
}
