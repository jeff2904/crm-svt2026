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
  await s.clickText('Marca y tema')
  await sleep(600)
  await s.evaluate(`(Array.from(document.querySelectorAll('*')).find((el) => el.textContent.trim() === 'Tema por temporada'))?.scrollIntoView({block:'start'})`)
  await sleep(500)
  console.log('section:', await s.evaluate(`document.body.innerText.includes('Tema por temporada')`))
  console.log('mode:', await s.evaluate(`document.body.innerText.includes('Automático') && document.body.innerText.includes('Manual')`))
  console.log('holiday:', await s.evaluate(`document.body.innerText.includes('Aniversario del taller')`))
  await s.screenshot('docs/screens/118-season-settings.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
