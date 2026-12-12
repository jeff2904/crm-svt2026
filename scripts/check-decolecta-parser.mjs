import { createSession } from './cdp-lib.mjs'

const s = await createSession()
try {
  await s.goto('http://127.0.0.1:5179/#/login')
  const result = await s.evaluate(`(async () => {
    const m = await import('/src/lib/dni.ts');
    const dni = await m.lookupDni('46027897', {
      enabled: true,
      provider: 'decolecta',
      urlTemplate: 'http://127.0.0.1:4600/v1/reniec/dni?numero={dni}',
      token: 'test-token',
    });
    const ruc = await m.lookupRuc('20601030013', {
      enabled: true,
      provider: 'decolecta',
      urlTemplate: 'http://127.0.0.1:4600/v1/sunat/ruc?numero={ruc}',
      token: 'test-token',
    });
    return { dni, ruc };
  })()`)
  console.log(JSON.stringify(result, null, 2))
  console.log('errors:', await s.consoleErrors())
} catch (e) {
  console.error('ERR', e.message)
} finally {
  s.close()
  process.exit(0)
}
