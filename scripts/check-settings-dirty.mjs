import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1200)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await sleep(1000)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(900)
  }
  const result = await s.evaluate(`(async () => {
    const dbmod = await import('/src/lib/db.ts');
    const before = await dbmod.getSettings();
    const oldColor = before.branding.brandColor;
    await dbmod.patchSettings((draft) => { draft.branding.brandColor = '#123456'; });
    const after = await dbmod.getSettings();
    const meta = await dbmod.db.syncMeta.get('state');
    await dbmod.patchSettings((draft) => { draft.branding.brandColor = oldColor; });
    const restored = await dbmod.getSettings();
    return { oldColor, changed: after.branding.brandColor, dirty: meta?.settingsDirty, restored: restored.branding.brandColor };
  })()`)
  console.log(JSON.stringify(result))
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-800)) } finally { s.close(); process.exit(0) }
