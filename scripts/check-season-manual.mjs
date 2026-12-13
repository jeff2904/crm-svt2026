import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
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
  const changed = await s.evaluate(`(async () => {
    const dbmod = await import('/src/lib/db.ts');
    await dbmod.patchSettings((draft) => {
      draft.branding.seasonal = { ...draft.branding.seasonal, mode: 'manual', manualSeasonId: 'fiestas-patrias' };
    });
    return true;
  })()`)
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1400)
  console.log('manual season:', await s.evaluate(`document.documentElement.dataset.season`))
  console.log('chip:', await s.evaluate(`document.body.innerText.includes('Fiestas Patrias')`))
  console.log('ornament:', await s.evaluate(`Boolean(document.querySelector('.svt-season-ornament'))`))
  await s.screenshot('docs/screens/119-season-fiestas.png')
  await s.evaluate(`(async () => {
    const dbmod = await import('/src/lib/db.ts');
    await dbmod.patchSettings((draft) => {
      draft.branding.seasonal = { ...draft.branding.seasonal, mode: 'auto', manualSeasonId: 'neutral' };
    });
  })()`)
  console.log('restored auto')
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
