import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1500)
  await s.click('[data-order-id]')
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await s.clickText('Editar')
  await s.waitFor(`document.body.innerText.includes('Cotización y repuestos')`, 10000)
  await s.clickText('Agregar repuesto o trabajo'); await sleep(500)
  const inputs = await s.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return [...dialog.querySelectorAll('input,textarea,select')].map((el, i) => ({
      i, tag: el.tagName, type: el.type, placeholder: el.placeholder, value: el.value,
      label: el.closest('div')?.parentElement?.innerText?.slice(0, 60)
    }));
  })()`)
  console.log(JSON.stringify(inputs, null, 2))
  await s.screenshot('screens/13-quote-modal.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-800))
} finally {
  s.close()
}

