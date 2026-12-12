import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()

async function setDialogNth(index, value) {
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
  await s.goto('http://127.0.0.1:5179/#/inventario')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await s.waitFor(`document.body.innerText.includes('Inventario')`, 15000)
  await s.screenshot('screens/28-inventario-empty.png')

  console.log('new product', await s.clickText('Nuevo producto'))
  await s.waitFor(`document.body.innerText.includes('Precio de venta y costo de compra')`, 10000)
  await sleep(400)
  const inputs = await s.evaluate(`(() => {
    const d = document.querySelector('[role="dialog"]');
    return [...d.querySelectorAll('input')].map((el, i) => ({ i, type: el.type, placeholder: el.placeholder, value: el.value }));
  })()`)
  console.log(JSON.stringify(inputs))
  await s.fillByPlaceholder('Ej. Cargador universal 65 W', 'Cargador USB-C 65 W')
  await s.fillByPlaceholder('Ej. CAR-65W', 'CAR-65W')
  await s.fillByPlaceholder('Opcional', 'Genérico')
  await setDialogNth(4, '35')
  await setDialogNth(5, '59.9')
  await setDialogNth(6, '12')
  await setDialogNth(7, '3')
  await sleep(300)
  await s.screenshot('screens/29-product-modal.png')
  console.log('save product', await s.clickText('Crear producto'))
  await sleep(1200)
  await s.screenshot('screens/30-inventario-filled.png')

  await s.goto('http://127.0.0.1:5179/#/ventas')
  await sleep(1200)
  await s.screenshot('screens/31-ventas.png')
  console.log('add to cart', await s.clickText('Cargador USB-C 65 W'))
  await sleep(600)
  await s.screenshot('screens/32-cart.png')
  console.log('cobrar', await s.clickText('Cobrar'))
  await sleep(1500)
  console.log('sale ok', await s.evaluate(`document.body.innerText.includes('Venta cobrada')`))
  await s.screenshot('screens/33-sale-success.png')
  console.log('print receipt', await s.clickText('Imprimir recibo'))
  await sleep(1200)
  await s.screenshot('screens/34-sale-receipt.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
  await s.screenshot('screens/95-sales-error.png')
} finally {
  s.close()
}
