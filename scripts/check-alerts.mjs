import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/#/')
  await sleep(900)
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
  const result = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('orders', 'readwrite');
      const store = tx.objectStore('orders');
      const all = store.getAll();
      all.onsuccess = () => {
        const rows = all.result;
        const fg = rows.find((o) => o.type === 'FG' && !o.deleted);
        const eg = rows.find((o) => o.type === 'EG' && !o.deleted);
        const part = rows.find((o) => o.id !== fg?.id && o.id !== eg?.id && !o.deleted);
        const old = '2026-12-04T15:00:00-05:00';
        if (fg) {
          fg.status = 'recibido';
          fg.createdAt = old;
          fg.statusSince = old;
          fg.statusHistory = [{ status: 'recibido', at: old, note: 'Recepción de prueba' }];
          fg.diagnosis = { ...fg.diagnosis, decision: 'pending' };
          fg.diagnosedAt = undefined;
          fg.quote = { ...fg.quote, items: [] };
          store.put(fg);
        }
        if (eg) {
          eg.status = 'diagnostico';
          eg.createdAt = old;
          eg.statusSince = old;
          eg.statusHistory = [{ status: 'diagnostico', at: old, note: 'En diagnóstico' }];
          eg.reviewedAt = undefined;
          store.put(eg);
        }
        if (part) {
          part.status = 'espera';
          part.waitReason = 'part';
          part.createdAt = '2026-11-24T15:00:00-05:00';
          part.statusSince = '2026-11-24T15:00:00-05:00';
          part.statusHistory = [{ status: 'espera', at: '2026-11-24T15:00:00-05:00', note: 'Esperando repuesto' }];
          store.put(part);
        }
        tx.oncomplete = () => resolve({ fg: fg?.folio, eg: eg?.folio, part: part?.folio });
        tx.onerror = () => reject(tx.error);
      };
    };
  }))()`)
  console.log('seeded:', JSON.stringify(result))
  await s.reload()
  await sleep(1800)
  console.log('alerts visible:', await s.evaluate(`document.body.innerText.match(/Alertas del taller[\\s\\S]{0,700}/)?.[0] || 'none'`))
  await s.screenshot('docs/screens/113-alerts-dashboard.png')
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-1000))
} finally {
  s.close()
  process.exit(0)
}
