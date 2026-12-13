import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ajustes')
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
  const op = await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Operación')?.textContent || ''`)
  if (op) {
    await s.clickText('Operación')
    await sleep(600)
  }
  console.log('alerts section:', await s.evaluate(`document.body.innerText.includes('Alertas de atención')`))
  console.log('holidays:', await s.evaluate(`document.body.innerText.includes('Feriados y días no laborables')`))
  console.log('fields:', await s.evaluate(`document.body.innerText.match(/Días para diagnóstico[\\s\\S]{0,300}/)?.[0] || 'none'`))
  await s.screenshot('docs/screens/115-alert-settings.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-1200)) } finally { s.close(); process.exit(0) }
