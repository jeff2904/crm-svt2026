import http from 'node:http'

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }
  const url = new URL(req.url, 'http://127.0.0.1:4600')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (url.pathname === '/v1/reniec/dni' && url.searchParams.get('numero') === '46027897') {
    res.end(
      JSON.stringify({
        first_name: 'ROXANA KARINA',
        first_last_name: 'DELGADO',
        second_last_name: 'HUAMANI',
        full_name: 'DELGADO HUAMANI ROXANA KARINA',
        document_number: '46027897',
      }),
    )
    return
  }
  if (url.pathname === '/v1/sunat/ruc' && url.searchParams.get('numero') === '20601030013') {
    res.end(
      JSON.stringify({
        razon_social: 'REXTIE S.A.C.',
        numero_documento: '20601030013',
        estado: 'ACTIVO',
        condicion: 'HABIDO',
        direccion: 'AV. JOSE GALVEZ BARRENECHEA NRO 566 INT. 101 URB. CORPAC',
        distrito: 'SAN ISIDRO',
        provincia: 'LIMA',
        departamento: 'LIMA',
      }),
    )
    return
  }
  res.writeHead(404)
  res.end(JSON.stringify({ error: 'not found' }))
})
server.listen(4600, '127.0.0.1', () => console.log('mock decolecta on 4600'))
