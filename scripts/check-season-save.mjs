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
  await sleep(500)
  const manual = await s.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Manual'); if (!b) return false; b.click(); return true })()`)
  await sleep(400)
  const selected = await s.evaluate(`(() => {
    const sel = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent.includes('Fiestas Patrias')));
    if (!sel) return false;
    sel.value = 'fiestas-patrias';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`)
  await sleep(300)
  const saved = await s.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Guardar temporadas')); if (!b) return false; b.click(); return true })()`)
  await sleep(1200)
  const data = await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); const st = await db.getSettings(); return { mode: st.branding.seasonal?.mode, manual: st.branding.seasonal?.manualSeasonId, attr: document.documentElement.dataset.season }; })()`)
  console.log('manual:', manual, 'selected:', selected, 'saved:', saved, JSON.stringify(data))
  await s.evaluate(`(async () => { const db = await import('/src/lib/db.ts'); await db.patchSettings((d) => { d.branding.seasonal = { ...d.branding.seasonal, mode: 'auto', manualSeasonId: 'neutral' }; }); })()`)
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
