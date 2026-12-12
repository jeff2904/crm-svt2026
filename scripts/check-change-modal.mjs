import { createSession, sleep } from './cdp-lib.mjs'

const OLD = 'OtraClave789'
const NEW = 'FinalClave999'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/login')
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  await s.fillByPlaceholder('Tu contraseña', OLD)
  await s.clickText('Iniciar sesión')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  await s.goto('http://127.0.0.1:5179/#/ajustes?tab=security')
  await s.waitFor(`document.body.innerText.includes('Cambiar contraseña')`, 15000)
  await s.fillByPlaceholder('Tu contraseña actual', OLD)
  await s.fillByPlaceholder('Mínimo 8 caracteres', NEW)
  await s.fillByPlaceholder('Repite la contraseña', NEW)
  await s.clickText('Actualizar contraseña')
  await s.waitFor(`document.body.innerText.includes('Guarda tu nuevo código')`, 25000)
  console.log('code modal opened: true')
  await s.screenshot('docs/screens/110-auth-change-modal.png')
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  await s.clickText('He guardado el código')
  await sleep(500)
  console.log('modal closed:', !(await s.evaluate(`document.body.innerText.includes('Guarda tu nuevo código')`)))
  await s.click('button[title="Cerrar sesión"]')
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  await sleep(300)
  await s.fillByPlaceholder('Tu contraseña', NEW)
  await s.clickText('Iniciar sesión')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('new password works: true')
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
