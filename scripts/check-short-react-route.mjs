import { createSession, sleep } from './cdp-lib.mjs'
const s = await createSession()
try {
  await s.setViewport(1440, 1100)
  await s.goto('http://127.0.0.1:5179/s/TESTCODE')
  await sleep(1600)
  console.log('title text:', await s.evaluate(`document.body.innerText.includes('Seguimiento de servicio técnico')`))
  console.log('root page?', await s.evaluate(`document.body.innerText.includes('Panel del taller')`))
  console.log('not found:', await s.evaluate(`document.body.innerText.includes('No encontramos esta orden')`))
  console.log('body:', (await s.text('body')).slice(0, 500).replace(/\n+/g, ' | '))
  console.log('errors:', await s.consoleErrors())
} catch (e) { console.error('ERR', e.message); console.log((await s.text('body')).slice(-900)) } finally { s.close(); process.exit(0) }
