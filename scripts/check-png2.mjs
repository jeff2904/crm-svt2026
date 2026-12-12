import fs from 'node:fs'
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
  await s.clickText('Ticket')
  await s.waitFor(`document.body.innerText.includes('Tiketera 80 mm')`, 10000)
  await sleep(600)

  await s.evaluate(`(() => {
    window.__downloads = [];
    window.__lastHref = null;
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) {
        window.__lastHref = this.href;
        window.__downloads.push({ download: this.download, length: this.href.length });
        return;
      }
      return original.call(this);
    };
    return true;
  })()`)

  console.log('click', await s.clickText('PNG'))
  await sleep(1000)
  console.log('toasts@1s', await s.evaluate(`[...document.querySelectorAll('[role="status"]')].map((el) => el.innerText)`))
  console.log('button@1s', await s.evaluate(`[...document.querySelectorAll('button')].filter((b) => (b.textContent || '').includes('PNG')).map((b) => ({ text: b.innerText, disabled: b.disabled }))`))
  await sleep(2500)
  console.log('downloads', await s.evaluate(`window.__downloads`))
  const info = await s.evaluate(`(async () => {
    const href = window.__lastHref;
    if (!href) return { ok: false };
    const img = new Image();
    img.src = href;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) nonWhite += 1;
    }
    return { ok: true, width: canvas.width, height: canvas.height, nonWhite, total: canvas.width * canvas.height, hrefLength: href.length };
  })()`)
  console.log('image', info)
  console.log('toasts@3.5s', await s.evaluate(`[...document.querySelectorAll('[role="status"]')].map((el) => el.innerText)`))
  console.log('errors', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  console.log((await s.text('body')).slice(-700))
} finally {
  s.close()
  process.exit(0)
}
