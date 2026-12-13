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
  await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); await db.patchSettings((d) => { d.branding.theme = 'dark'; }); })()`)
  await sleep(800)
  console.log('theme:', await s.evaluate(`document.documentElement.dataset.theme`))
  console.log('season:', await s.evaluate(`document.documentElement.dataset.season`))
  await s.screenshot('docs/screens/121-season-dark.png')
  await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); await db.patchSettings((d) => { d.branding.theme = 'auto'; }); })()`)
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-800)) } finally { s.close(); process.exit(0) }
