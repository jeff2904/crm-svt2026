import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1800)
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)
  await s.fillByPlaceholder('73819204', '12345678')
  await s.waitFor(`document.body.innerText.includes('Datos obtenidos automáticamente')`, 12000)
  await sleep(300)
  const dniValues = await s.evaluate(`(() => ({
    name: document.querySelector('input[placeholder="Ej. María Fernanda Ríos"]')?.value,
    address: document.querySelector('input[placeholder="Calle / referencia"]')?.value,
    city: document.querySelector('input[placeholder="Iquitos"]')?.value,
  }))()`)
  console.log('DNI result', JSON.stringify(dniValues))
  await s.screenshot('screens/76-dni-lookup.png')

  await s.evaluate(`(() => {
    const sel = document.querySelectorAll('select')[0];
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(sel, 'RUC');
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`)
  await sleep(400)
  await s.fillByPlaceholder('20610365885', '20123456789')
  await sleep(1600)
  if (!(await s.evaluate(`document.body.innerText.includes('Datos obtenidos automáticamente')`))) {
    await s.waitFor(`document.body.innerText.includes('Datos obtenidos automáticamente')`, 12000)
  }
  await sleep(300)
  const rucValues = await s.evaluate(`(() => ({
    name: document.querySelector('input[placeholder="Ej. María Fernanda Ríos"]')?.value,
    address: document.querySelector('input[placeholder="Calle / referencia"]')?.value,
  }))()`)
  console.log('RUC result', JSON.stringify(rucValues))
  await s.screenshot('screens/77-ruc-lookup.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-700))
  await s.screenshot('screens/87-api-error.png')
} finally {
  s.close()
}
