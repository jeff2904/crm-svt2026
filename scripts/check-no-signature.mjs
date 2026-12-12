import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Busca al cliente antes de registrarlo')`, 15000)
  console.log('desktop pointer', await s.evaluate(`window.matchMedia('(hover: hover) and (pointer: fine)').matches`))

  await s.fillByPlaceholder('Ej. María Fernanda Ríos', 'Cliente Sin Firma')
  await s.fillByPlaceholder('73819204', '87654321')
  await s.fillByPlaceholder('923835011', '999111222')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Código QR del activo')`, 12000)
  await s.fillByPlaceholder('Televisor, laptop, impresora…', 'Radio')
  await s.fillByPlaceholder('TCL, Philips, AOC…', 'Sony')
  await s.fillByPlaceholder('Ej. 43S6500', 'CFD-S10')
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Checklist estético')`, 12000)
  await s.fillByPlaceholder(
    'Ej. El televisor enciende pero la pantalla queda en negro y se escucha un zumbido.',
    'No enciende; el cliente solicita revisión.',
  )
  await s.clickText('Continuar')
  await s.waitFor(`document.body.innerText.includes('Firma digital del cliente')`, 12000)
  console.log('optional note', await s.evaluate(`document.body.innerText.includes('En escritorio no es obligatorio firmar aquí')`))
  console.log('canvas present', await s.evaluate(`Boolean(document.querySelector('canvas'))`))
  await s.screenshot('docs/screens/98-signature-optional.png')
  await s.click('[role="checkbox"]')
  await sleep(300)
  await s.clickText('Confirmar recepción')
  await sleep(1800)
  console.log('success', await s.evaluate(`document.body.innerText.includes('Recepción registrada')`))
  console.log('pending signature copy', await s.evaluate(`document.body.innerText.includes('Firma pendiente')`))
  await s.screenshot('docs/screens/99-success-no-signature.png')
  const token = await s.evaluate(`(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('servitec-rj');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const all = db.transaction('orders', 'readonly').objectStore('orders').getAll();
      all.onsuccess = () => {
        const order = all.result.find((o) => o.client.name === 'Cliente Sin Firma');
        resolve({ id: order?.id, signature: order?.clientSignatureUrl });
      };
    };
  }))()`)
  console.log('stored', token)
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-900))
} finally {
  s.close()
  process.exit(0)
}
