import { createSession, sleep } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.setViewport(1440, 1050)
  await s.goto('http://127.0.0.1:4173/#/ajustes?tab=integrations')
  await s.waitFor(`document.body.innerText.includes('Consulta de DNI y RUC')`, 20000)
  await sleep(600)
  const measure = async () =>
    s.evaluate(`(() => {
      const sw = document.querySelector('[role="switch"]');
      const track = sw.getBoundingClientRect();
      const knob = sw.querySelector('span').getBoundingClientRect();
      return {
        checked: sw.getAttribute('aria-checked'),
        track: { left: track.left, right: track.right, width: track.width },
        knob: { left: knob.left, right: knob.right, width: knob.width },
        leftGap: Math.round(knob.left - track.left),
        rightGap: Math.round(track.right - knob.right),
      };
    })()`)
  console.log('off', await measure())
  await s.screenshot('docs/screens/86-toggle-off.png')
  await s.evaluate(`document.querySelector('[role="switch"]')?.click()`)
  await sleep(500)
  console.log('on', await measure())
  await s.screenshot('docs/screens/87-toggle-on.png')
  console.log('Errors:', await s.consoleErrors())
} finally {
  s.close()
  process.exit(0)
}
