import { createSession, sleep } from './cdp-lib.mjs'

const OLD = 'FinalClave999'
const NEW = 'OtraVez123'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ajustes?tab=security')
  await s.waitFor(`document.body.innerText.includes('Cambiar contraseña')`, 15000)
  await s.fillByPlaceholder('Tu contraseña actual', OLD)
  await s.fillByPlaceholder('Mínimo 8 caracteres', NEW)
  await s.fillByPlaceholder('Repite la contraseña', NEW)
  await s.clickText('Actualizar contraseña')
  await s.waitFor(`document.body.innerText.includes('Guarda tu nuevo código')`, 25000)
  console.log('modal opened: true')
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  const enabled = await s.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')];
    const b = buttons.find((x) => (x.textContent || '').trim() === 'Continuar');
    return b ? !b.disabled : false;
  })()`)
  console.log('continue enabled:', enabled)
  await s.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Continuar');
    b?.click();
  })()`)
  await sleep(600)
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
  console.log((await s.text('body')).slice(-1200))
} finally {
  s.close()
  process.exit(0)
}
