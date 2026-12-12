import { createSession, sleep } from './cdp-lib.mjs'

const EMAIL = 'admin.servitec@example.com'
const PASSWORD = 'Taller2026'
const NEW_PASSWORD = 'NuevaClave456'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/')
  await s.send('Page.reload', { ignoreCache: true })
  await s.waitFor(`document.body.innerText.includes('Crea la cuenta del taller')`, 20000)
  console.log('setup screen: true')
  await s.screenshot('docs/screens/100-auth-setup.png')

  await s.fillByPlaceholder('Ej. Ricardo Palma', 'Ricardo Palma')
  await s.fillByPlaceholder('admin@taller.com', EMAIL)
  await s.fillByPlaceholder('Mínimo 8 caracteres', PASSWORD)
  await s.fillByPlaceholder('Repite la contraseña', PASSWORD)
  await s.clickText('Crear cuenta segura')
  await s.waitFor(`document.body.innerText.includes('Guarda tu código de recuperación')`, 25000)
  const code = await s.evaluate(`(document.body.innerText.match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/) || [])[0] || ''`)
  console.log('recovery code captured:', Boolean(code), code)
  await s.screenshot('docs/screens/101-auth-recovery-code.png')
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  await s.clickText('Entrar al sistema')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('first login: true')
  await s.screenshot('docs/screens/102-auth-dashboard.png')

  await s.goto('http://127.0.0.1:5179/#/')
  await s.send('Page.reload', { ignoreCache: true })
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('session survives reload: true')

  await s.click('button[title="Bloquear sesión"]')
  await s.waitFor(`document.body.innerText.includes('Sesión bloqueada')`, 10000)
  console.log('lock screen: true')
  await s.screenshot('docs/screens/103-auth-locked.png')
  await s.fillByPlaceholder('Tu contraseña', 'Incorrecta123')
  await s.clickText('Desbloquear')
  await s.waitFor(`document.body.innerText.includes('Correo o contraseña incorrectos')`, 10000)
  console.log('wrong password handled: true')
  await s.fillByPlaceholder('Tu contraseña', PASSWORD)
  await s.clickText('Desbloquear')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('unlock: true')

  await s.click('button[title="Cerrar sesión"]')
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  console.log('logout: true')
  await s.screenshot('docs/screens/104-auth-login.png')

  await s.fillByPlaceholder('admin@taller.com', EMAIL)
  await s.fillByPlaceholder('Tu contraseña', PASSWORD)
  await s.clickText('Iniciar sesión')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('login again: true')

  await s.click('button[title="Cerrar sesión"]')
  await s.waitFor(`document.body.innerText.includes('Bienvenido de nuevo')`, 15000)
  await s.goto('http://127.0.0.1:5179/#/recuperar')
  await s.waitFor(`document.body.innerText.includes('Restablece tu contraseña')`, 15000)
  await s.fillByPlaceholder('admin@taller.com', EMAIL)
  await s.fillByPlaceholder('XXXX-XXXX-XXXX-XXXX', code)
  await s.fillByPlaceholder('Mínimo 8 caracteres', NEW_PASSWORD)
  await s.fillByPlaceholder('Repite la contraseña', NEW_PASSWORD)
  await s.clickText('Restablecer contraseña')
  await s.waitFor(`document.body.innerText.includes('Guarda tu nuevo código')`, 25000)
  const newCode = await s.evaluate(`(document.body.innerText.match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/) || [])[0] || ''`)
  console.log('recovery reset: true, new code captured:', Boolean(newCode))
  await s.screenshot('docs/screens/105-auth-recovery-reset.png')
  await s.evaluate(`document.querySelector('[role="checkbox"]')?.click()`)
  await sleep(200)
  await s.clickText('Entrar al sistema')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 15000)
  console.log('login after recovery: true')

  const orders = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').count();
      all.onsuccess = () => resolve(all.result);
    };
  }))()`)
  console.log('local orders preserved:', orders)
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1200))
} finally {
  s.close()
  process.exit(0)
}
