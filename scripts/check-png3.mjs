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
    window.__pngBlob = null;
    const original = URL.createObjectURL;
    URL.createObjectURL = function (blob) {
      if (blob && blob.type === 'image/png') window.__pngBlob = blob;
      return original.call(URL, blob);
    };
    return true;
  })()`)
  await s.clickText('PNG')
  await sleep(1800)
  const info = await s.evaluate(`(async () => {
    const blob = window.__pngBlob;
    if (!blob) return { ok: false, reason: 'no blob' };
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite += 1;
    }
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
    return { ok: true, size: blob.size, type: blob.type, width: bitmap.width, height: bitmap.height, nonWhite, total: bitmap.width * bitmap.height, dataUrl };
  })()`)
  if (info.ok) {
    const base64 = info.dataUrl.split(',')[1]
    fs.writeFileSync('docs/screens/92-png-export.png', Buffer.from(base64, 'base64'))
    console.log({ ...info, dataUrl: undefined })
  } else {
    console.log(info)
  }
} catch (e) {
  console.error('ERR', e.message)
} finally {
  s.close()
  process.exit(0)
}
