import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/ajustes')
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
  await s.clickText('Operación')
  await sleep(500)
  console.log(JSON.stringify(await s.evaluate(`(() => {
    return [...document.querySelectorAll('label')].map((l) => {
      const input = l.parentElement?.querySelector('input,select,textarea');
      return { label: l.textContent.trim(), value: input?.value, type: input?.type };
    }).filter((x) => x.label.includes('Días') || x.label.includes('Abandono'));
  })()`), null, 2))
  const saveInfo = await s.evaluate(`(() => {
    const section = [...document.querySelectorAll('section,div')].find((el) => el.textContent.includes('Alertas de atención') && el.textContent.includes('Guardar cambios') && el.className.includes('card'));
    return section ? Array.from(section.querySelectorAll('button')).filter((b) => b.textContent.includes('Guardar')).map((b) => b.textContent.trim()) : [];
  })()`)
  console.log('save buttons:', JSON.stringify(saveInfo))
} catch (e) { console.error('ERR', e.message) } finally { s.close(); process.exit(0) }
