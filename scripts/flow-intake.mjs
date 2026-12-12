import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
const log = (...args) => console.log(...args)

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1800)
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 20000)

  await s.fillByPlaceholder('Ej. María Fernanda Ríos', 'María Fernanda Ríos')
  await s.fillByPlaceholder('73819204', '73819204')
  await s.fillByPlaceholder('923835011', '923835011')
  await s.fillByPlaceholder('Calle / referencia', 'Calle Las Flores 245')
  await sleep(400)
  log('continuar1', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Código QR del activo')`, 12000)
  await s.screenshot('screens/03-recepcion-paso2.png')

  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Televisor')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'TCL')
  await s.fillByPlaceholder('Ej. 43S6500', '43S6500')
  await s.fillByPlaceholder('Serie del fabricante', 'SN-TCL-8891')
  await sleep(300)
  log('continuar2', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Checklist estético')`, 12000)
  await s.screenshot('screens/04-recepcion-paso3.png')

  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'Enciende pero la pantalla queda en negro; se escucha un zumbido y el led parpadea.',
  )
  await s.clickText('Cargador')
  await s.clickText('Control remoto')
  await s.clickText('Rayaduras')
  await s.clickText('¿Se cobró al ingreso?')
  await sleep(400)
  log('continuar3', await s.clickText('Continuar'))
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 12000)
  await s.screenshot('screens/05-recepcion-paso4.png')

  await s.click('[role="checkbox"]')
  const scrolled = await s.evaluate(`(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    c.scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  })()`)
  await sleep(800)
  const rect = await s.evaluate(`(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, scrollY: window.scrollY };
  })()`)
  log('scrolled', scrolled, 'canvas', rect)
  if (rect && rect.y > 0 && rect.y < 1000) {
    for (let pass = 0; pass < 2; pass++) {
      await s.drag(
        { x: rect.x + 80, y: rect.y + rect.h * (0.62 - pass * 0.15) },
        { x: rect.x + rect.w - 100, y: rect.y + rect.h * (0.48 - pass * 0.12) },
        20,
      )
      await sleep(200)
    }
    await sleep(500)
  }
  log('signature ok?', await s.evaluate(`document.body.innerText.includes('Firma capturada correctamente')`))
  log('click usar firma', await s.clickText('Usar firma'))
  await sleep(600)
  log('signature ok2?', await s.evaluate(`document.body.innerText.includes('Firma capturada correctamente')`))
  await s.screenshot('screens/06-recepcion-firmada.png')

  log('confirm', await s.clickText('Confirmar recepción'))
  await sleep(2000)
  await s.waitFor(`document.body.innerText.includes('Recepción registrada')`, 15000)
  log('success')
  await s.screenshot('screens/07-recepcion-exito.png')
  console.log('Errors:', await s.consoleErrors())
} catch (error) {
  console.error('FLOW ERROR:', error.message)
  console.log((await s.text('body')).slice(-1200))
  await s.screenshot('screens/99-error.png')
} finally {
  s.close()
}

