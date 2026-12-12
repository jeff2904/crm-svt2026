import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:5179/#/')
  await s.waitFor(`document.querySelector('h1')?.textContent.includes('Buenos') || document.querySelector('h1')?.textContent.includes('Buenas')`, 25000)
  await sleep(1200)
  console.log('H1:', await s.text('h1'))
  console.log('Body preview:', (await s.text('body')).slice(0, 400))
  console.log('Errors:', await s.consoleErrors())
  console.log('Saved:', await s.screenshot('screens/01-dashboard-empty.png'))
} finally {
  s.close()
}

