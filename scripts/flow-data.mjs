import fs from 'node:fs'
import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  fs.rmSync('C:/Temp/svt-downloads', { recursive: true, force: true })
  fs.mkdirSync('C:/Temp/svt-downloads', { recursive: true })
  await s.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: 'C:/Temp/svt-downloads' })
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/ajustes?tab=data')
  await s.send('Page.reload', { ignoreCache: true })
  await sleep(1600)
  await s.waitFor(`document.body.innerText.includes('Respaldo y restauración')`, 15000)
  await s.screenshot('screens/74-ajustes-datos.png')
  console.log('export', await s.clickText('Descargar respaldo JSON'))
  await sleep(1500)
  console.log('files:', fs.readdirSync('C:/Temp/svt-downloads'))
  const files = fs.readdirSync('C:/Temp/svt-downloads')
  if (files.length) {
    const stat = fs.statSync('C:/Temp/svt-downloads/' + files[0])
    console.log('backup bytes', stat.size)
    const backup = JSON.parse(fs.readFileSync('C:/Temp/svt-downloads/' + files[0], 'utf8'))
    console.log('backup summary', { app: backup.app, orders: backup.orders.length, clients: backup.clients.length, products: backup.products.length, sales: backup.sales.length, transactions: backup.transactions.length })
  }
  await s.screenshot('screens/75-ajustes-datos-after.png')
  console.log('Errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
  await s.screenshot('screens/88-data-error.png')
} finally {
  s.close()
}
