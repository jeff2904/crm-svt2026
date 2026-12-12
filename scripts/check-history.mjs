import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ordenes')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  const id = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => resolve(all.result.find((o) => o.type === 'FG' && o.status === 'entregado').id);
    };
  }))()`)
  await s.goto('http://127.0.0.1:5179/#/ordenes/' + id)
  await s.waitFor(`document.body.innerText.includes('Progreso del servicio')`, 15000)
  await sleep(700)
  await s.screenshot('docs/screens/93-order-detail-top.png')

  const overlap = await s.evaluate(`(() => {
    window.scrollTo(0, 700);
    const cards = [...document.querySelectorAll('.card')];
    const econ = cards.find((el) => (el.innerText || '').includes('CIERRE ECONÓMICO'));
    const quick = cards.find((el) => (el.innerText || '').includes('ACCESOS RÁPIDOS'));
    if (!econ || !quick) return null;
    const a = econ.getBoundingClientRect();
    const b = quick.getBoundingClientRect();
    return { econBottom: Math.round(a.bottom), quickTop: Math.round(b.top), overlap: a.bottom > b.top + 1, position: getComputedStyle(econ).position };
  })()`)
  console.log('layout', overlap)
  await s.screenshot('docs/screens/94-order-detail-scrolled.png')

  const filled = await s.evaluate(`(() => {
    const ta = [...document.querySelectorAll('textarea')].find((t) => (t.placeholder || '').includes('Se revisó la fuente'));
    if (!ta) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, 'Se reemplazó la fuente de poder y dos condensadores hinchados. Se probó el encendido y la imagen durante 30 minutos.');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    const tech = document.querySelector('input[placeholder="Responsable técnico"]');
    if (tech) {
      const iset = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      iset.call(tech, 'Frankie');
      tech.dispatchEvent(new Event('input', { bubbles: true }));
      tech.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  })()`)
  console.log('filled', filled)
  await sleep(400)
  const saved = await s.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Guardar');
    if (!btn) return false;
    btn.click();
    return true;
  })()`)
  console.log('save', saved)
  await sleep(1300)
  console.log('saved text present', await s.evaluate(`document.body.innerText.includes('Trabajo técnico guardado') || document.body.innerText.includes('Guardado. Puedes actualizarlo')`))
  await s.screenshot('docs/screens/95-order-work-saved.png')

  await s.goto('http://127.0.0.1:5179/#/e/EQ-2026-0001')
  await sleep(1300)
  console.log('history has falla', await s.evaluate(`document.body.innerText.includes('Falla reportada')`))
  console.log('history has work', await s.evaluate(`document.body.innerText.includes('Se reemplazó la fuente de poder')`))
  await s.screenshot('docs/screens/96-equipment-history.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
