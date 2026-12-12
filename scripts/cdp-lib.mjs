import fs from 'node:fs'
import path from 'node:path'

const DEBUG_HOST = 'http://127.0.0.1:9223'

export async function createSession() {
  const targets = await fetch(`${DEBUG_HOST}/json/list`).then((r) => r.json())
  let page = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'))
  if (!page) {
    page = await fetch(`${DEBUG_HOST}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json())
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = reject
  })
  let nextId = 1
  const pending = new Map()
  const events = []
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const waiter = pending.get(message.id)
      if (!waiter) return
      pending.delete(message.id)
      if (message.error) waiter.reject(new Error(`${message.error.message} (${message.error.code})`))
      else waiter.resolve(message.result)
    } else {
      events.push(message)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    }
    return result.result.value
  }

  const waitFor = async (expression, timeout = 15000) => {
    const start = Date.now()
    while (Date.now() - start < timeout) {
      try {
        if (await evaluate(expression)) return true
      } catch {
        /* aún cargando */
      }
      await sleep(250)
    }
    throw new Error(`Timeout esperando: ${expression}`)
  }

  const goto = async (url) => {
    await send('Page.navigate', { url })
    await sleep(400)
  }

  const setViewport = async (width, height, mobile = false) => {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
      screenWidth: width,
      screenHeight: height,
    })
  }

  const screenshot = async (file, options = {}) => {
    const result = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: Boolean(options.full),
      fromSurface: true,
    })
    const target = path.resolve(file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, Buffer.from(result.data, 'base64'))
    return target
  }

  const clickText = async (text, selector = 'button,a,label,[role="button"]') => {
    return evaluate(`(() => {
      const elements = [...document.querySelectorAll(${JSON.stringify(selector)})];
      const target = elements.find((el) => (el.textContent || '').trim().replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}));
      if (!target) return false;
      target.scrollIntoView({ block: 'center' });
      target.click();
      return true;
    })()`)
  }

  const click = async (selector) => {
    return evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    })()`)
  }

  const fill = async (selector, value) => {
    return evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    })()`)
  }

  const fillByPlaceholder = async (placeholder, value) =>
    evaluate(`(() => {
      const el = document.querySelector('input[placeholder=${JSON.stringify(placeholder)}], textarea[placeholder=${JSON.stringify(placeholder)}]');
      if (!el) return false;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    })()`)

  const jsClick = async (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)

  const text = async (selector = 'body') => evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText || ''`)

  const mouse = async (type, x, y, extra = {}) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra })

  const drag = async (from, to, steps = 12) => {
    await mouse('mousePressed', from.x, from.y, { buttons: 1 })
    for (let i = 1; i <= steps; i++) {
      const x = from.x + ((to.x - from.x) * i) / steps
      const y = from.y + ((to.y - from.y) * i) / steps + Math.sin((i / steps) * Math.PI) * 10
      await mouse('mouseMoved', x, y, { buttons: 1 })
      await sleep(14)
    }
    await mouse('mouseReleased', to.x, to.y, { buttons: 0 })
  }

  const consoleErrors = () =>
    events
      .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && ['error', 'warning'].includes(e.params.entry.level)))
      .map((e) =>
        e.method === 'Runtime.exceptionThrown'
          ? e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text
          : `${e.params.entry.level}: ${e.params.entry.text}`,
      )

  const close = () => ws.close()

  return { send, evaluate, waitFor, goto, setViewport, screenshot, clickText, click, fill, fillByPlaceholder, jsClick, text, mouse, drag, consoleErrors, close, events }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
