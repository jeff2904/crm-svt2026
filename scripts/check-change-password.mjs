import { createSession, sleep } from './cdp-lib.mjs'

const OLD = 'NuevaClave456'
const NEW = 'OtraClave789'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ajustes?tab=security')
  await s.waitFor(`document.body.innerText.includes('Cambiar contraseña')`, 15000)
  await s.fillByPlaceholder('Tu contraseña actual', OLD)
  await s.fillByPlaceholder('Mínimo 8 caracteres', NEW)
  await s.fillByPlaceholder('Repite la contraseña', NEW)
  await s.clickText('Actualizar contraseña')
  await s.waitFor(`document.body.innerText.includes('Nuevo código de recuperación')`, 25000)
  console.log('change password: true')
  await s.screenshot('docs/screens/107-auth-change-password.png')
  await s.click('button[title="Cerrar sesión"]')
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  await sleep(400)
  await s.fillByPlaceholder('Tu contraseña', NEW)
  await s.clickText('Iniciar sesión')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('login with new password: true')
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
