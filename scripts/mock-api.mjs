import http from 'node:http'

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }
  const url = new URL(req.url, 'http://127.0.0.1:4599')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (url.pathname === '/dni/12345678') {
    res.end(
      JSON.stringify({
        success: true,
        data: {
          dni: '12345678',
          nombres: 'JUAN CARLOS',
          apellidoPaterno: 'RAMOS',
          apellidoMaterno: 'DIAZ',
          direccion: 'Av. Los Álamos 123',
        },
      }),
    )
    return
  }
  if (url.pathname === '/ruc/20123456789') {
    res.end(
      JSON.stringify({
        success: true,
        data: {
          ruc: '20123456789',
          razonSocial: 'EMPRESA DEMO SOCIEDAD ANONIMA CERRADA',
          domicilioFiscal: 'Calle Comercio 456, Iquitos',
          estado: 'ACTIVO',
        },
      }),
    )
    return
  }
  res.writeHead(404)
  res.end(JSON.stringify({ error: 'not found' }))
})
server.listen(4599, '127.0.0.1', () => console.log('mock api on 4599'))
