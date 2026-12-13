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
  const selected = await s.evaluate(`(() => {
    const select = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent.includes('Fiestas Patrias')));
    if (!select) return false;
    select.value = 'fiestas-patrias';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`)
  await sleep(500)
  const info = await s.evaluate(`(() => {
    const card = document.querySelector('[data-season="fiestas-patrias"].bg-season-soft, [data-season="fiestas-patrias"]');
    const chip = card?.querySelector('.svt-season-chip');
    return {
      card: Boolean(card),
      chip: chip?.textContent?.trim(),
      background: card ? getComputedStyle(card).backgroundColor : null,
      accent: card ? getComputedStyle(card).getPropertyValue('--season-accent').trim() : null,
      globalSeason: document.documentElement.dataset.season,
    };
  })()`)
  console.log('selected:', selected, JSON.stringify(info))
  await s.evaluate(`(Array.from(document.querySelectorAll('*')).find((el) => el.textContent.trim() === 'Tema por temporada'))?.scrollIntoView({block:'start'})`)
  await sleep(400)
  await s.screenshot('docs/screens/122-season-preview.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
