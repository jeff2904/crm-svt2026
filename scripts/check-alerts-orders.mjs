import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ordenes')
  await sleep(1200)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await sleep(900)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(800)
  }
  const info = await s.evaluate(`(() => {
    const selects = [...document.querySelectorAll('select')];
    const target = selects.find((sel) => [...sel.options].some((o) => o.textContent.includes('Todas las alertas')));
    return { found: Boolean(target), options: target ? [...target.options].map((o) => o.textContent.trim()) : [] };
  })()`)
  console.log(JSON.stringify(info))
  if (info.found) {
    await s.evaluate(`(() => {
      const selects = [...document.querySelectorAll('select')];
      const target = selects.find((sel) => [...sel.options].some((o) => o.textContent.includes('Todas las alertas')));
      target.value = 'diagnosis';
      target.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
    await sleep(700)
    console.log('filtered text:', (await s.evaluate(`document.body.innerText.match(/resultado\\(s\\)[\\s\\S]{0,500}/)?.[0]`)) || 'none')
    await s.screenshot('docs/screens/116-alerts-orders-filter.png')
  }
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
