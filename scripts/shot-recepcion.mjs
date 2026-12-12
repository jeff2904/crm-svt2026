import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/recepcion')
  await s.waitFor(`document.body.innerText.includes('Nueva recepción')`, 20000)
  await sleep(800)
  console.log('Errors:', await s.consoleErrors())
  console.log('Saved:', await s.screenshot('screens/02-recepcion-paso1.png'))
  console.log((await s.text('body')).slice(0, 1200))
} finally {
  s.close()
}

