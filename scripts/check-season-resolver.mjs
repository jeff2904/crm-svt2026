import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.goto('http://127.0.0.1:5179/?t=' + Date.now() + '#/')
  await sleep(1000)
  if (await s.evaluate(`document.body.innerText.includes('Bienvenido de nuevo')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Iniciar sesión')
    await sleep(800)
  }
  if (await s.evaluate(`document.body.innerText.includes('Sesión bloqueada')`)) {
    await s.fillByPlaceholder('Tu contraseña', 'OtraVez123')
    await s.clickText('Desbloquear')
    await sleep(700)
  }
  const out = await s.evaluate(`(async () => {
    const db = await import('/src/lib/db.ts');
    const seasons = await import('/src/lib/seasons.ts');
    const settings = await db.getSettings();
    const base = JSON.parse(JSON.stringify(settings));
    const test = (date, extra = {}) => {
      const s = JSON.parse(JSON.stringify(base));
      s.branding.seasonal = { ...s.branding.seasonal, mode: 'auto', ...extra };
      return seasons.resolveSeason(s, new Date(date + 'T15:00:00-05:00')).id;
    };
    return {
      navidad: test('2026-12-25'),
      anoNuevo: test('2027-01-01'),
      verano: test('2027-02-10'),
      fiestas: test('2026-07-25'),
      semanaSanta: test('2026-04-01'),
      aniversario: test('2026-09-15', { anniversaryDate: '09-15' }),
      neutral: test('2026-06-15'),
      manual: test('2026-06-15', { mode: 'manual', manualSeasonId: 'navidad' }),
      off: test('2026-12-25', { mode: 'off' }),
    };
  })()`)
  console.log(JSON.stringify(out, null, 2))
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message) } finally { s.close(); process.exit(0) }
