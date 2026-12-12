import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1800)
  await s.waitFor(`document.body.innerText.includes('Panel del taller')`, 15000)
  await s.screenshot('docs/screens/82-dashboard-final-light.png')
  console.log('light ok')

  // Cambiar a oscuro con el botón de tema del topbar
  const theme = await s.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Tema:'));
    if (!btn) return null;
    return btn.getAttribute('aria-label');
  })()`)
  console.log('theme button', theme)
  await s.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Tema:'));
    btn?.click();
    return true;
  })()`)
  await sleep(900)
  await s.screenshot('docs/screens/83-dashboard-final-dark.png')

  // Volver a claro
  await s.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Tema:'));
    btn?.click();
    return true;
  })()`)
  await sleep(900)
  await s.screenshot('docs/screens/84-dashboard-final-light2.png')

  await s.goto('http://127.0.0.1:5179/#/reportes')
  await sleep(1200)
  await s.screenshot('docs/screens/85-reportes-final.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
} finally {
  s.close()
  process.exit(0)
}
