import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1100)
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
  const closed = await s.evaluate(`(() => { const b = document.querySelector('[aria-label="Cerrar sesión"]'); if (!b) return false; b.click(); return true })()`)
  await sleep(900)
  console.log('logout:', closed, 'login:', await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`))
  await s.screenshot('docs/screens/120-season-login.png')
  console.log('season attr:', await s.evaluate(`document.documentElement.dataset.season`))
  console.log('errors:', await s.consoleErrors())
  if (closed) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await sleep(900)
  }
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-800)) } finally { s.close(); process.exit(0) }
