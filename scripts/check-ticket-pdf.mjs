import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: 'C:\\Temp\\svt-ticket-downloads' })
  await s.goto('http://127.0.0.1:4179/t/TESTCODE')
  await sleep(1400)
  await s.evaluate(`Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Descargar PDF'))?.click()`)
  await sleep(300)
  await s.fillByPlaceholder('DNI registrado', '73819204')
  await s.evaluate(`Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.includes('Descargar PDF')).at(-1)?.click()`)
  await sleep(3500)
  console.log('modal', await s.evaluate(`document.body.innerText.includes('Validar documento')`))
  console.log('error text', await s.evaluate(`document.body.innerText.includes('No se pudo generar')`))
  console.log('errors', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message) } finally { s.close(); process.exit(0) }
