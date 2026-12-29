// Prueba en Edge o Chrome sin ventana. Uso: node test/navegador.mjs [carpeta de capturas]
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const web = fileURLToPath(new URL('../web', import.meta.url)), salida = process.argv[2]
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
let avisos = null, lugares = null
const srv = createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname
  if (p.endsWith('avisos.json') && avisos) return r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(avisos))
  if (/lugares\/\d+\.json$/.test(p) && avisos) return r.writeHead(lugares ? 200 : 404, { 'content-type': 'application/json' }).end(JSON.stringify(lugares))
  const f = normalize(join(web, p.endsWith('/') ? p + 'index.html' : p))
  if (!f.startsWith(web) || !existsSync(f)) return r.writeHead(404).end()
  r.writeHead(200, { 'content-type': mime[extname(f)] ?? 'text/plain' }).end(readFileSync(f))
})
await new Promise(ok => srv.listen(0, '127.0.0.1', ok))
const url = `http://127.0.0.1:${srv.address().port}/`
const exe = [process.env.NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(x => x && existsSync(x))
const perfil = mkdtempSync(join(tmpdir(), 'plan-'))
const nav = spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const limite = setTimeout(() => { console.error('Se pasó del tiempo'); nav.kill(); process.exit(1) }, salida ? 110_000 : 60_000)
const ws0 = await new Promise(ok => { let b = ''; nav.stderr.on('data', d => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) ok(m[0]) }) })
const pag = (await (await fetch(`http://${new URL(ws0).host}/json`)).json()).find(t => t.type === 'page')
const ws = new WebSocket(pag.webSocketDebuggerUrl); await new Promise(ok => ws.onopen = ok)
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
let mapa = salida ? 'vivo' : 'ok', pedidos = 0 // con carpeta de salida usa el mapa real del SENAMHI
let n = 0; const esp = new Map(), errores = []
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) { const [ok, mal] = esp.get(m.id); m.error ? mal(new Error(m.error.message)) : ok(m.result) }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description)
  if (m.method === 'Fetch.requestPaused') {
    const requestId = m.params.requestId; pedidos++
    if (mapa === 'vivo') cdp('Fetch.continueRequest', { requestId })
    else if (mapa === 'caido') cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionFailed' })
    else cdp('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'image/png' }], body: PNG })
  }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errores.push(m.params.entry.text + ' ' + m.params.entry.url)
}
const cdp = (method, params = {}) => new Promise((ok, mal) => { esp.set(++n, [ok, mal]); ws.send(JSON.stringify({ id: n, method, params })) })
const js = async e => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description); return r.result.value }
const hasta = async e => { for (let i = 0; i < 100; i++) { if (await js(e).catch(() => false)) return; await new Promise(s => setTimeout(s, 100)) } throw new Error('No ocurrió: ' + e) }
const foto = async (nombre, alto) => { if (salida) writeFileSync(join(salida, nombre), Buffer.from((await cdp('Page.captureScreenshot', { captureBeyondViewport: !alto })).data, 'base64')) }
const ancho = (w, h) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 })
const ir = async (u = url) => { await cdp('Page.navigate', { url: u }); await hasta('document.readyState==="complete" && (!document.getElementById("zona")?.hidden || !document.getElementById("buscar")?.hidden)') }
try {
  for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cdp(d + '.enable')
  await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://idesep.senamhi.gob.pe/*' }] })
  await cdp('Emulation.setCPUThrottlingRate', { rate: 6 }); await ancho(360, 740)
  const cabe = async q => assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'), q + ' se desborda')
  const t0 = Date.now(); await ir(); console.log('abre con CPU 6 veces más lenta en', Date.now() - t0, 'ms')
  await cabe('la entrada'); await hasta('document.getElementById("fallo").hidden'); await new Promise(s => setTimeout(s, 300)); await foto('1-entrada.png')

  await js(`(()=>{const t=document.getElementById('texto');t.value='chulucanas';t.dispatchEvent(new Event('input'))})()`)
  await js(`document.querySelector('#resultados button').click()`)
  assert.equal(await js('location.search'), '?zona=200401')

  // Hora de Lima: el aviso rige de 1 p. m. a 1 p. m.
  const hoy = new Date(Date.now() - 18 * 3600_000).toISOString().slice(0, 10)
  const caso = (v, o = {}) => ({ obtenido_en: new Date().toISOString(), fecha_lluvia: hoy, fecha_quebradas: hoy, distritos: { 200401: v, 200405: [4, 4] }, rios: [{ rio: 'Piura', estacion: 'Tambogrande', nivel: 4, lat: -4.9369, lon: -80.3437, medido: new Date().toISOString(), desborde: true }], ...o })
  const lista = (o = {}) => ({ fecha: hoy, faltan: [], distritos: { 200401: [...Array(7)].map((_, i) => ['colegio', `1435${i} <b>San José</b>`, i ? 2 : 4, -5.1, -80.1]) }, ...o })
  lugares = lista()
  for (const [nom, a, texto] of [['rojo', caso([4, 4]), 'Aviso rojo'], ['naranja', caso([3, 1]), 'Aviso naranja'], ['amarillo', caso([1, 2]), 'Aviso amarillo'], ['sin', caso([1, 1]), 'Sin aviso'], ['viejo', caso([1, 1], { fecha_lluvia: '2026-01-01' }), 'El aviso venció el '], ['roto', { distritos: 5 }, 'No tenemos el aviso']]) {
    avisos = a; await ir(); await hasta(`document.getElementById('titulo').textContent.startsWith(${JSON.stringify(texto)})`)
    await cabe(nom); await hasta('document.getElementById("fallo").hidden')
    assert.equal(await js('document.getElementById("whatsapp").hidden'), nom === 'viejo' || nom === 'roto')
    if (nom === 'rojo') { assert.match(await js('document.getElementById("rios").innerText'), /Tambogrande[^]*Puede desbordarse/); assert.ok(await js('document.getElementById("titulo").getBoundingClientRect().bottom<innerHeight'), 'el aviso no se ve sin bajar') }
    if (nom === 'naranja') assert.equal(await js('document.querySelector("[name=capa]:checked").value'), 'lluvia')
    const alaVista = await js('document.getElementById("familia").getBoundingClientRect().bottom<=innerHeight+1')
    if (nom !== 'rojo') assert.ok(alaVista, 'el plan familiar no se ve sin bajar'); else assert.equal(await js('getComputedStyle(document.getElementById("familia")).position'), 'static')
    await foto(`2-${nom}.png`)
  }

  // Lugares en riesgo: cinco y luego todos; si falta una capa o el archivo, lo dice
  const mapaAntes = mapa; mapa = 'ok'; await cdp('Emulation.setCPUThrottlingRate', { rate: 1 })
  const verLug = async (l, texto) => { lugares = l; avisos = caso([4, 4]); await ir(); await hasta(`${texto}.test(document.getElementById('lugares').innerText)`) }
  await verLug(lista(), '/14350 <b>San José/'); assert.equal(await js('document.querySelectorAll("#lugares li").length'), 5)
  await js('document.getElementById("lugares-todos").click()'); assert.equal(await js('document.querySelectorAll("#lugares li").length'), 7); assert.ok(await js('document.getElementById("lugares-todos").hidden')); await cabe('los lugares')
  await verLug(lista({ faltan: ['colegio'], distritos: {} }), '/No sabemos[^]*No pudimos leer: colegios/')
  await verLug(lista({ fecha: '2026-01-01' }), '/No pudimos leer la lista/')
  // En un departamento nunca visto no hay copia guardada: tiene que decirlo sin romperse
  lugares = null; avisos = caso([4, 4], { distritos: { 150101: [4, 4] } }); await ir(url + '?zona=150101'); await hasta(`/No pudimos leer la lista/.test(document.getElementById('lugares').innerText)`)
  avisos = caso([4, 4]); await ir(url + '?zona=200401'); mapa = mapaAntes; lugares = lista(); errores.splice(0, errores.length, ...errores.filter(e => !/404.*lugares/.test(e)))

  // Si el aviso cambia con la página abierta, el mapa cambia junto con el botón
  avisos = caso([4, 4]); await ir(); await hasta('/huaicos/.test(document.getElementById("capa").alt)')
  avisos = caso([3, 1]); await js('document.dispatchEvent(new Event("visibilitychange"))'); await hasta('/lluvia/.test(document.getElementById("capa").alt)')

  avisos = caso([4, 4])
  if (salida) { avisos = null; await ancho(1280, 800); await ir(); await hasta('document.getElementById("fallo").hidden'); await new Promise(s => setTimeout(s, 2500)); await foto('3-pc.png', true); await ancho(390, 844); await ir(); await hasta('document.getElementById("fallo").hidden'); await new Promise(s => setTimeout(s, 2500)); await foto('3-celular.png'); await foto('3-primera.png', true); avisos = caso([4, 4]); await ancho(360, 740) }

  // Ubicación: concedida, negada y fuera del país
  const ubicar = async (pos, espera) => { await js(`navigator.geolocation.getCurrentPosition=(ok,mal)=>${pos};document.getElementById('volver').click();document.getElementById('cambiar').click();document.getElementById('ubicar').click()`); await hasta(espera) }
  await ubicar('ok({coords:{latitude:-5.1,longitude:-80.16}})', `document.querySelector('#resultados button')?.textContent.startsWith('Chulucanas')`)
  await ubicar('ok({coords:{latitude:40,longitude:-3}})', `/no estás en el Perú/.test(document.getElementById('ubicando').textContent)`)
  await ubicar('mal({code:1})', `/No diste permiso/.test(document.getElementById('ubicando').textContent)`)
  await js(`(()=>{const t=document.getElementById('texto');t.value='<img src=x onerror=alert(1)>';t.dispatchEvent(new Event('input'))})()`); assert.match(await js('document.getElementById("resultados").textContent'), /No encontramos/)

  // SENAMHI caído: reintenta, avisa, y el botón sirve
  mapa = 'caido'; pedidos = 0; await ir(); await hasta(`/no cargó/.test(document.getElementById('fallo').textContent)`); assert.ok(pedidos >= 8, 'no reintentó'); await foto('4-sin-mapa.png', true)
  mapa = 'ok'; await js(`document.querySelector('#fallo button').click()`); await hasta('document.getElementById("fallo").hidden')

  // Plan familiar: guarda, no inyecta y cabe en una hoja
  await cdp('Page.navigate', { url: url + 'plan/' }); await hasta('document.querySelectorAll("#escala dt").length===6')
  await js(`(()=>{const f=document.forms[0];f.punto.value='<img src=x> la losa deportiva San Miguel, al costado del colegio';f.contacto.value='tía Rosa, 987 654 321';f.querySelector('[name=tengo][value=Silbato]').click();for(const c of f.querySelectorAll('[name=hay]'))c.checked=true;f.dispatchEvent(new Event('input'))})()`)
  await cdp('Page.reload'); await hasta('document.getElementById("v-punto")?.textContent.includes("<img")'); assert.equal(await js('document.querySelectorAll("img").length'), 0)
  assert.ok(await js(`document.querySelector('[value=Silbato]').checked`), 'no guardó la mochila')
  const wa = await js(`decodeURIComponent(document.getElementById('enviar').href)`)
  assert.match(wa, /losa deportiva[^]*tía Rosa[^]*- Botiquín[^]*- Medicinas y receta/); assert.doesNotMatch(wa, /- Silbato/)
  await cabe('el plan'); await foto('5-plan.png')
  const pdf = Buffer.from((await cdp('Page.printToPDF', { preferCSSPageSize: true, printBackground: true })).data, 'base64')
  if (salida) writeFileSync(join(salida, 'hoja.pdf'), pdf)
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length, 1, 'la hoja impresa no cabe en una página')

  // Sin internet: avisos, mapa y plan
  await ir(); assert.equal(await js('document.querySelector("#familia a").textContent'), 'Ver el plan'); await js('navigator.serviceWorker.ready.then(()=>1)'); await ir(); srv.closeAllConnections(); await new Promise(ok => srv.close(ok)); mapa = 'caido'
  await ir(); await hasta('document.getElementById("titulo").textContent==="Aviso rojo"'); assert.ok(await js('document.fonts.check("16px Archivo")'))
  await cdp('Page.navigate', { url: url + 'plan/' }); await hasta('document.querySelectorAll("#escala dt").length===6'); console.log('abre sin internet: sí')
  assert.deepEqual(errores.filter(e => !/ERR_CONNECTION_(REFUSED|FAILED)/.test(e)), [], 'errores en consola')
  console.log('ok')
} finally {
  clearTimeout(limite); await cdp('Browser.close').catch(() => {}); srv.close()
  await new Promise(ok => { if (nav.exitCode !== null) ok(); nav.once('exit', ok); setTimeout(ok, 3000) })
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Windows suelta los archivos tarde */ }
}
process.exit(process.exitCode ?? 0)
