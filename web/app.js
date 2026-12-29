import { estado, conRio, causa, dia, reloj, PASOS, COLOR, cercanos, riosCerca, lugaresDe, buscar, recuadro, mensaje, nombre } from './avisos.js'
const $ = id => document.getElementById(id), CLAVE = 'avisos-cerca'
const el = (tag, props = {}, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n }
const leer = async u => { const r = await fetch(u, { signal: AbortSignal.timeout?.(20_000) }); if (!r.ok) throw new Error(r.status); return r.json() }
const memoria = { get: () => { try { return localStorage.getItem(CLAVE) } catch { return null } }, set: v => { try { localStorage.setItem(CLAVE, v) } catch { /* sin permiso: la zona queda en la dirección */ } } }

let distritos = [], avisos = null, lugares = null, zona = null, yo = null, alto = .3

// --- Mapa: imágenes que dibuja el propio SENAMHI (WMS, de acceso libre) ---
const WMS = 'https://idesep.senamhi.gob.pe/geoserver/wms?service=WMS&version=1.1.1&request=GetMap&styles=&srs=EPSG:4326&format=image/png&transparent=true'
const CAPAS = { base: 'g_carto_fundamento:distritos_ign', rio: 'g_carto_fundamento:rios_area_ign', quebradas: 'g_acti_quebrada:view_av_activ_qdra', lluvia: 'g_prono_pp_24h:view_aviso24h' }
const PERU = { lat: -9.2, lon: -75, alto: 10.4 }
const capa = () => document.querySelector('[name=capa]:checked').value
let vuelta = 0
const cargar = (url, ms = 9000) => new Promise((ok, mal) => {
  const i = new Image(), t = setTimeout(() => { i.src = ''; mal(new Error('tardó demasiado')) }, ms)
  i.onload = () => { clearTimeout(t); ok(url) }; i.onerror = () => { clearTimeout(t); mal(new Error('no cargó')) }
  i.src = url
})
async function insistir(url, vigente) {
  // El servidor del SENAMHI deja sin respuesta parte de las conexiones: se intenta hasta 4 veces.
  for (let n = 1; ; n++) {
    try { return await cargar(url) } catch (e) { if (n === 4 || !vigente()) throw e; await new Promise(s => setTimeout(s, 600 * n)) }
  }
}
function verMapa() {
  const id = ++vuelta, caja = $('lienzo'), w = caja.clientWidth, h = caja.clientHeight
  if (!w || !h) return
  const conZona = zona && zona[4] !== null, c = conZona ? { lat: yo?.lat ?? zona[4], lon: yo?.lon ?? zona[5], alto } : { ...PERU, alto: Math.max(PERU.alto, 7 * h / w) }
  const bbox = recuadro(c.lat, c.lon, c.alto, w / h), k = Math.min(2, devicePixelRatio || 1, 1600 / Math.max(w, h))
  const cual = capa()
  const url = c => `${WMS}&layers=${c}&width=${Math.round(w * k)}&height=${Math.round(h * k)}&bbox=${bbox.map(x => x.toFixed(4))}&_=${Math.floor(Date.now() / 1800_000)}`
  const vigente = () => id === vuelta
  marcar(bbox, w, h, conZona)
  $('fallo').hidden = false; $('fallo').textContent = 'Cargando el mapa del SENAMHI'
  for (const i of ['base', 'capa', 'rio']) $(i).style.visibility = 'hidden'
  const poner = (img, u) => { if (!vigente()) return; $(img).src = u; $(img).style.visibility = '' }
  insistir(url(CAPAS.base), vigente).then(u => poner('base', u)).catch(() => {})
  if (conZona) insistir(url(CAPAS.rio), vigente).then(u => poner('rio', u)).catch(() => {})
  insistir(url(CAPAS[cual]), vigente).then(u => {
    poner('capa', u)
    if (!vigente()) return
    $('capa').alt = `Zonas con aviso de ${cual === 'lluvia' ? 'lluvia' : 'huaicos'} alrededor de ${conZona ? nombre(zona) : 'todo el Perú'}`
    $('fallo').hidden = true
  }).catch(() => {
    if (vigente()) $('fallo').replaceChildren('El mapa del SENAMHI no cargó. ', el('button', { className: 'enlace', textContent: 'Intentar otra vez', onclick: verMapa }))
  })
}
function marcar([x0, y0, x1, y1], w, h, conZona) {
  const pts = [], libres = [], enMapa = (lat, lon) => ({ x: (lon - x0) / (x1 - x0) * w, y: (y1 - lat) / (y1 - y0) * h })
  const poner = (texto, lat, lon, clase, dy) => {
    const p = enMapa(lat, lon), m = texto.length * 4.4 + 12, caja = [p.x - m, p.y + dy - 13, p.x + m, p.y + dy + 13]
    if (caja[0] < 0 || caja[2] > w || caja[1] < 66 || caja[3] > h - 74 || libres.some(b => caja[0] < b[2] && caja[2] > b[0] && caja[1] < b[3] && caja[3] > b[1])) return
    libres.push(caja)
    const n = el('span', { className: clase, textContent: texto }); n.style.left = `${p.x}px`; n.style.top = `${p.y + dy}px`; pts.push(n)
  }
  if (conZona) {
    const c = yo ?? { lat: zona[4], lon: zona[5] }, p = enMapa(c.lat, c.lon), i = el('i', { className: 'yo' })
    i.style.left = `${p.x}px`; i.style.top = `${p.y}px`; pts.push(i); libres.push([p.x - 14, p.y - 14, p.x + 14, p.y + 14])
    poner(yo ? 'Estás aquí' : zona[3], c.lat, c.lon, 'mio', -28)
    for (const r of riosCerca(avisos, c.lat, c.lon) ?? []) poner(`Río ${r.rio}: aviso ${COLOR[r.nivel]}`, r.lat, r.lon, `letrero ${COLOR[r.nivel]}`, 24)
    for (const { d } of cercanos(distritos, c.lat, c.lon).slice(1, 60)) if (pts.length < 11) poner(d[3], d[4], d[5], '', 0)
  }
  $('marcas').replaceChildren(...pts)
}
for (const r of document.querySelectorAll('[name=capa]')) r.onchange = () => { r.dataset.tocada = ''; verMapa() }
$('acercar').onclick = () => { alto = Math.max(.08, alto / 1.8); verMapa() }
$('alejar').onclick = () => { alto = Math.min(3, alto * 1.8); verMapa() }
let espera; addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(verMapa, 250) })

// --- Zona elegida ---
const fila = (texto, detalle, nivel, km) => [el('span', {}, el('b', { textContent: texto }), el('small', { textContent: detalle })), el('i', { className: COLOR[nivel], textContent: COLOR[nivel] }), el('span', { className: 'km', textContent: km === null ? '' : `${Math.max(1, Math.round(km))} km` })]
function verZona() {
  const c = zona[4] === null ? null : yo ?? { lat: zona[4], lon: zona[5] }
  const rios = c ? riosCerca(avisos, c.lat, c.lon) ?? [] : [], fijo = t => t.replace(/ ([ap])\. m\./g, '\u00a0$1.\u00a0m.')
  const e = conRio(estado(avisos, zona[0]), rios), caja = $('aviso'), sabe = e.tipo === 'aviso' || e.tipo === 'sin-aviso'
  caja.className = e.tipo === 'aviso' ? COLOR[e.nivel] : e.tipo
  if (sabe) {
    const hasta = `hasta ${dia(e.vence)} ${reloj(e.vence)}`
    $('titulo').textContent = e.tipo === 'aviso' ? `Aviso ${COLOR[e.nivel]}` : 'Sin aviso'
    $('causa').textContent = e.tipo === 'aviso' ? fijo(causa(e, hasta)) : fijo(`El SENAMHI no anuncia lluvia peligrosa ni huaicos ${hasta}`)
    $('leido').textContent = fijo(`Leído ${dia(e.obtenido)} ${reloj(e.obtenido)}`)
  } else {
    const vencio = e.vence <= Date.now()
    $('titulo').textContent = vencio ? fijo(`El aviso venció ${dia(e.vence)} ${reloj(e.vence)}`.replace(' hoy', '')) : 'No tenemos el aviso escrito'
    $('causa').textContent = (vencio ? 'Esperamos el nuevo del SENAMHI. Mientras tanto, mira' : 'Mira') + ' de qué color está tu zona en el mapa, que viene directo del SENAMHI.'
    $('leido').textContent = e.obtenido ? `Lo último que leímos fue ${dia(e.obtenido)} ${reloj(e.obtenido)}` : ''
  }
  $('leido').append(' ', el('a', { href: 'https://observatorio.senamhi.gob.pe/gestion-riesgo-desastres/activacion-quebradas', textContent: 'Ver aviso oficial' }))
  // Sin aviso escrito se muestran los pasos de naranja: sirven con cualquier color y no mandan a nadie a la calle.
  $('pasos').replaceChildren(...PASOS[sabe ? e.nivel : 3].map(t => el('li', { textContent: t })))
  $('rios').hidden = !rios.length
  $('rios').lastElementChild.replaceChildren(...rios.slice(0, 4).map(r => el('li', {}, ...fila(`Río ${r.rio} en ${r.estacion}`, `${r.desborde ? 'Puede desbordarse. ' : ''}Medido ${dia(Date.parse(r.medido))} ${reloj(Date.parse(r.medido))}`, r.nivel, r.km))))
  const vec = c && sabe ? cercanos(distritos, c.lat, c.lon).filter(v => v.d !== zona && v.km < 60).map(v => ({ ...v, e: estado(avisos, v.d[0]) })).filter(v => v.e.tipo === 'aviso').slice(0, 5) : []
  $('vecinos').hidden = !vec.length
  $('vecinos').lastElementChild.replaceChildren(...vec.map(v => el('li', {}, el('button', { onclick: () => elegir(v.d) }, ...fila(v.d[3], causa(v.e), v.e.nivel, v.km)))))
  verLugares(sabe); verFamilia()
  $('whatsapp').hidden = !sabe
  if (sabe) $('whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(mensaje(zona, e, location.protocol === 'https:' ? location.href : ''))
  if (sabe && !document.querySelector('[name=capa][data-tocada]')) document.querySelector(`[name=capa][value=${e.quebrada < 2 && e.lluvia >= 2 ? 'lluvia' : 'quebradas'}]`).checked = true
}
function verFamilia() {
  let listo = false
  try { listo = !!JSON.parse(localStorage.getItem('plan-familia'))?.punto } catch { /* sin permiso o dañado: se invita a armarlo */ }
  const [t, p, b] = listo ? ['Tu familia ya tiene un plan', 'Está guardado en este equipo.', 'Ver el plan'] : ['¿Tu familia tiene un plan?', 'Dónde encontrarse, a quién avisar y qué llevar.', 'Armar el plan']
  $('familia').className = listo ? 'listo' : ''
  $('familia').querySelector('h2').textContent = t; $('familia').querySelector('p').textContent = p; $('familia').querySelector('a').textContent = b
}
const TIPO = { poblado: ['Centro poblado', 'poblados'], salud: ['Establecimiento de salud', 'establecimientos de salud'], colegio: ['Colegio', 'colegios'] }
let todos = false
function verLugares(sabe) {
  // lugares: null mientras se baja, false si no se pudo leer
  const ls = lugaresDe(lugares, avisos, zona[0], yo), faltan = ls ? lugares.faltan.map(t => TIPO[t][1]) : []
  $('lugares').hidden = !sabe || lugares === null || ls?.length === 0 && !faltan.length
  if ($('lugares').hidden) return
  $('lugares-nota').textContent = !ls ? 'No pudimos leer la lista de lugares en riesgo.'
    : `${ls.length ? 'El SENAMHI avisa de posibles huaicos en estos lugares.' : 'No sabemos si hay lugares en riesgo.'}${faltan.length ? ` No pudimos leer: ${faltan.join(' y ')}.` : ''}`
  $('lugares-lista').replaceChildren(...(ls ?? []).slice(0, todos ? undefined : 5).map(l => el('li', {}, ...fila(l.nombre, TIPO[l.tipo][0], l.nivel, l.km))))
  $('lugares-todos').hidden = todos || !(ls?.length > 5)
  $('lugares-todos').textContent = `Ver los ${ls?.length} lugares`
}
$('lugares-todos').onclick = () => { todos = true; verLugares(true); const sexto = $('lugares-lista').children[5]; sexto.tabIndex = -1; sexto.focus() }
async function traerLugares() {
  const d = zona[0], l = await leer(`datos/lugares/${d.slice(0, 2)}.json`).catch(() => false)
  if (zona[0] !== d) return
  // Si falla al refrescar se conserva la lista anterior; lugaresDe() la descarta si es de otro día.
  lugares = l || lugares || false
  verZona()
}
function elegir(d, aqui = null) {
  if (zona?.[0].slice(0, 2) !== d[0].slice(0, 2)) lugares = null
  todos = false
  zona = d; yo = aqui; alto = .3; callar()
  memoria.set(d[0]); history.replaceState(null, '', `?zona=${d[0]}`)
  $('lugar').textContent = nombre(d); document.title = `El Niño en ${d[3]}`
  $('buscar').hidden = true; $('zona').hidden = false; $('cambiar').hidden = false
  document.body.classList.add('con-zona')
  verZona(); verMapa(); traerLugares(); scrollTo(0, 0); document.querySelector('main').scrollTop = 0
}
function verBuscar() {
  callar(); $('buscar').hidden = false; $('zona').hidden = true; $('cambiar').hidden = true; $('volver').hidden = !zona
  $('texto').value = ''; $('resultados').replaceChildren(); $('ubicando').textContent = ''
  if (zona) { scrollTo(0, 0); $('buscar').scrollIntoView(); $('texto').focus() }
}
const opcion = (d, aqui) => el('li', {}, el('button', { onclick: () => elegir(d, aqui) }, el('b', { textContent: d[3] }), el('small', { textContent: `${d[2]}, ${d[1]}` })))
$('cambiar').onclick = verBuscar
$('volver').onclick = () => elegir(zona, yo)
$('texto').oninput = ev => {
  const r = buscar(distritos, ev.target.value)
  $('ubicando').textContent = ''
  $('resultados').replaceChildren(...(r.length || !ev.target.value.trim() ? r.map(d => opcion(d)) : [el('li', { textContent: 'No encontramos ese distrito. Prueba con el nombre de la provincia.' })]))
}
$('texto').onkeydown = ev => { if (ev.key === 'Enter') $('resultados').querySelector('button')?.click() }
$('ubicar').onclick = () => {
  const mal = t => { $('ubicando').textContent = t; $('texto').focus() }
  if (!navigator.geolocation) return mal('Este navegador no da la ubicación. Escribe tu distrito.')
  $('ubicando').textContent = 'Buscando dónde estás'
  navigator.geolocation.getCurrentPosition(({ coords: { latitude: lat, longitude: lon } }) => {
    const c = cercanos(distritos, lat, lon).slice(0, 5)
    if (!c.length || c[0].km > 150) return mal('Parece que no estás en el Perú. Escribe el distrito que quieres ver.')
    $('ubicando').textContent = '¿En cuál de estos distritos estás?'
    $('resultados').replaceChildren(...c.map(x => opcion(x.d, { lat, lon })))
    $('resultados').querySelector('button').focus()
  }, e => mal(!isSecureContext ? 'Tu ubicación solo funciona con https. Escribe tu distrito.' : e.code === 1 ? 'No diste permiso para usar tu ubicación. Escribe tu distrito.' : 'No pudimos ubicarte. Escribe tu distrito.'), { timeout: 10_000 })
}

// --- Voz ---
const voz = globalThis.speechSynthesis, rotulo = $('oir').lastElementChild
const callar = () => { voz?.cancel(); rotulo.textContent = 'Escuchar el aviso' }
$('oir').hidden = !voz
$('oir').onclick = () => {
  if (rotulo.textContent !== 'Escuchar el aviso') return callar()
  const partes = [zona[3], $('titulo').textContent, $('causa').textContent, 'Qué hacer ahora', ...[...$('pasos').children].map(x => x.textContent), ...[...$('ya').children].map(x => x.textContent)]
  const u = new SpeechSynthesisUtterance(partes.map(t => t.replace(/\.$/, '')).join('. ').replaceAll('\u00a0', ' ').replaceAll('p. m.', 'de la tarde').replaceAll('a. m.', 'de la mañana'))
  u.lang = 'es-PE'; u.voice = voz.getVoices().find(v => /^es[-_](PE|MX|US|419)/.test(v.lang)) ?? voz.getVoices().find(v => v.lang.startsWith('es')) ?? null
  u.rate = .95; u.onend = callar; u.onerror = callar
  voz.cancel(); voz.speak(u); rotulo.textContent = 'Detener'
}
addEventListener('pagehide', callar)

// --- Arranque ---
let mediaHora = Math.floor(Date.now() / 1800_000)
async function traerAvisos() {
  try { avisos = await leer('datos/avisos.json') } catch { /* se conserva lo último; estado() decide si aún vale */ }
  if (!zona || $('zona').hidden) return
  const antes = capa()
  verZona(); traerLugares()
  if (capa() !== antes) verMapa()
}
await Promise.all([
  leer('datos/distritos.json').then(d => { distritos = d }).catch(() => { $('ubicando').textContent = 'No se pudo cargar la lista de distritos. Revisa tu conexión y vuelve a abrir la página.' }),
  traerAvisos(),
])
const pedida = new URLSearchParams(location.search).get('zona') ?? memoria.get(), inicial = distritos.find(d => d[0] === pedida)
if (inicial) elegir(inicial); else { verBuscar(); verMapa() }
const refrescar = async () => {
  if (document.hidden) return
  await traerAvisos()
  const m = Math.floor(Date.now() / 1800_000)
  if (m !== mediaHora || !$('fallo').hidden) { mediaHora = m; verMapa() }
}
setTimeout(traerAvisos, 7000) // con red lenta, sw.js entrega primero lo guardado; aquí ya llegó lo nuevo
setInterval(refrescar, 10 * 60_000)
document.addEventListener('visibilitychange', refrescar); addEventListener('online', refrescar)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js')
