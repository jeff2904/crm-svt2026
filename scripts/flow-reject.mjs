import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()

try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)

  await s.fillByPlaceholder('Ej. 73819204, 20610365885, María o 923…', 'María')
  await sleep(700)
  await s.clickText('María Fernanda Ríos')
  await sleep(400)
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Código QR del activo')`, 12000)

  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Impresora')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'Epson')
  await s.fillByPlaceholder('Ej. 43S6500', 'L3250')
  await s.fillByPlaceholder('Serie del fabricante', 'EP-L3250-991')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Checklist estético')`, 12000)

  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'Imprime con líneas y no reconoce el cartucho negro.',
  )
  console.log(
    'charge toggle',
    await s.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('No, se cobra al diagnóstico'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`),
  )
  await sleep(500)
  console.log('charged now?', await s.evaluate(`document.body.innerText.includes('Sí, cobrado ahora')`))
  await s.screenshot('screens/53-fg-charged-step.png')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 12000)

  await s.click('[role="checkbox"]')
  await s.evaluate(`document.querySelector('canvas')?.scrollIntoView({ block: 'center', behavior: 'instant' })`)
  await sleep(700)
  const rect = await s.evaluate(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  if (rect && rect.y > 0 && rect.y < 1000) {
    await s.drag({ x: rect.x + 90, y: rect.y + 100 }, { x: rect.x + rect.w - 120, y: rect.y + 70 }, 18)
    await sleep(300)
  }
  await s.clickText('Usar firma')
  await sleep(400)
  await s.clickText('Confirmar recepción')
  await s.waitFor(`document.body.innerText.includes('Recepción registrada')`, 15000)
  await sleep(700)
  await s.clickText('Ver orden')
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await sleep(700)

  console.log('reject', await s.clickText('Cliente rechazó'))
  await sleep(600)
  await s.screenshot('screens/54-reject-confirm.png')
  console.log('confirm reject', await s.clickText('Sí, registrar'))
  await sleep(1500)
  await s.screenshot('screens/55-no-reparado.png')
  console.log('status no reparado', await s.evaluate(`document.body.innerText.includes('No reparado')`))

  console.log('deliver', await s.clickText('Entregar equipo'))
  await s.waitFor(`Boolean(document.querySelector('[role="dialog"]'))`, 8000)
  await sleep(500)
  await s.screenshot('screens/56-deliver-rejected.png')
  await s.clickText('Confirmar entrega')
  await sleep(2200)
  await s.clickText('Tamaño Carta')
  await sleep(800)
  await s.screenshot('screens/57-acta-rejected.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1500))
  await s.screenshot('screens/92-reject-error.png')
} finally {
  s.close()
}
