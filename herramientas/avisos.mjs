// Lee los avisos vigentes del SENAMHI y escribe web/datos/avisos.json.
// La corre GitHub Actions cada hora. Si el SENAMHI no responde desde el extranjero, tiene que correr en una PC en el Perú.
// Si algo falla, no toca el archivo anterior: la web ve que está viejo y lo dice.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const BASE = 'https://idesep.senamhi.gob.pe/geoserver'
const wfs = (esp, capa) => `${BASE}/${esp}/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=${esp}:${capa}`
const LLUVIA = wfs('g_prono_pp_24h', 'view_aviso24h')
const QUEBRADAS = wfs('g_acti_quebrada', 'view_av_activ_qdra')
const RIOS = wfs('g_dbphisis', 'aviso_hidro_pub')

export const clave = (...p) => p.join('|').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9|]/g, '')

// Distritos que el SENAMHI escribe distinto a la lista del INEI.
const ALIAS = {
  'TACNA|TARATA|HEROESALBARRACIN': 'TACNA|TARATA|HEROESALBARRACINCHUCATAMANI',
  'HUANUCO|LEONCIOPRADO|DANIELALOMIAROBLES': 'HUANUCO|LEONCIOPRADO|DANIELALOMIASROBLES',
  'CUSCO|LACONVENCION|KIMBIRI': 'CUSCO|LACONVENCION|QUIMBIRI',
  'CAJAMARCA|CONTUMAZA|SANTACRUZDETOLED': 'CAJAMARCA|CONTUMAZA|SANTACRUZDETOLEDO',
  'ANCASH|HUARAZ|PAMPASGRANDE': 'ANCASH|HUARAZ|PAMPAS',
  'JUNIN|CHUPACA|SANJUANDEISCOS': 'JUNIN|CHUPACA|SANJUANDEYSCOS',
}
const claveSenamhi = p => { const k = clave(p.nombdep, p.nombprov, p.nombdist); return ALIAS[k] ?? k }

function entidades(json, capa) {
  if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features)) throw new Error(`${capa}: el SENAMHI cambió el formato`)
  return json.features
}
function nivelCampo(v) {
  const m = /^Nivel ([1-4])$/.exec(v ?? '')
  if (!m) throw new Error(`Nivel desconocido: ${v}`)
  return +m[1]
}
/** La capa de quebradas dejó de traer `nivel` en diciembre de 2026. Sin él, el nivel se deduce del texto oficial. */
export function nivelQuebrada(p) {
  if (p.nivel) return nivelCampo(p.nivel)
  const t = `${p.descripcion} ${p.recomendacion}`
  if (/magnitud extrema/i.test(t)) return 4
  if (/magnitud moderada/i.test(t)) {
    if (/Evitar actividades en áreas expuestas/i.test(t)) return 3
    if (/^Estar atentos a la información oficial/i.test(p.recomendacion)) return 2
  }
  throw new Error(`Texto de quebradas desconocido: ${t.slice(0, 200)}`)
}
/** Avisos de ríos vigentes, por estación. Un color o una fecha que no se entienda hace fallar la lectura de ríos. */
export function leerRios(json) {
  const titulo = t => t.toLowerCase().replace(/(^|[\s.(])\p{L}/gu, c => c.toUpperCase()).replace(/ (De|Del|La|Las|Los|El)(?= )/g, c => c.toLowerCase())
  return entidades(json, 'ríos').map(({ properties: p }) => {
    const nivel = { AMARILLO: 2, NARANJA: 3, ROJO: 4 }[p.color_text], lat = +p.latitud, lon = +p.longitud
    const rio = /\bR[IÍ]O (.+?) - ESTACI[OÓ]N/i.exec(p.titulo)?.[1]
    if (!nivel || !rio || !lat || !lon || !Number.isFinite(Date.parse(p.fecha_hora))) throw new Error(`Aviso de río desconocido: ${p.titulo} (${p.color_text})`)
    return { rio: titulo(rio), estacion: titulo(p.nom_estacion.replace(/^(PTE\.?|PUENTE) /i, 'puente ')).replace(/^Puente/, 'puente'), nivel, lat, lon, medido: p.fecha_hora, desborde: /desborde/i.test(p.peligro_nivel) }
  })
}
function fechaUnica(fs, capa) {
  const s = new Set(fs.map(f => String(f.properties.fecha).slice(0, 10)))
  if (s.size !== 1 || !/^\d{4}-\d\d-\d\d$/.test([...s][0])) throw new Error(`${capa}: fechas inesperadas ${[...s]}`)
  return [...s][0]
}
const enAnillo = (x, y, a) => {
  let d = false
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [xi, yi] = a[i], [xj, yj] = a[j]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d
  }
  return d
}
export function dentro(lon, lat, g) {
  const ps = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null
  if (!ps) throw new Error(`Geometría inesperada: ${g?.type}`)
  return ps.some(([ext, ...huecos]) => enAnillo(lon, lat, ext) && !huecos.some(h => enAnillo(lon, lat, h)))
}

/** distritos: [ubigeo, dep, prov, dist, lat, lon]. Devuelve { ubigeo: [lluvia, quebrada] }; null = no se pudo saber. */
export function calcular(lluviaJson, quebradasJson, distritos) {
  const ll = entidades(lluviaJson, 'lluvia'), qs = entidades(quebradasJson, 'quebradas')
  if (!ll.length) throw new Error('lluvia: la capa vino vacía')
  const zonas = ll.map(f => ({ n: nivelCampo(f.properties.nivel), g: f.geometry }))
  const porDistrito = new Map()
  for (const { properties: p } of qs) {
    const k = claveSenamhi(p)
    porDistrito.set(k, Math.max(porDistrito.get(k) ?? 1, nivelQuebrada(p)))
  }
  // Un nombre que no calza puede ser cualquiera de su provincia: ahí no se afirma "sin aviso", queda como no se sabe.
  const lista = new Set(distritos.map(([, ...p]) => clave(...p.slice(0, 3))))
  const sinUbicar = [...porDistrito.keys()].filter(k => !lista.has(k)), dudosas = new Set(sinUbicar.map(k => k.slice(0, k.lastIndexOf('|'))))
  const out = {}
  for (const [id, dep, prov, dist, lat, lon] of distritos) {
    const k = clave(dep, prov, dist)
    // Límite conocido: la lluvia se mira en la capital del distrito, no en todo su territorio; con los límites distritales sería exacto
    const ns = lat === null ? [] : zonas.filter(z => dentro(lon, lat, z.g)).map(z => z.n)
    out[id] = [ns.length ? Math.max(...ns) : null, qs.length ? porDistrito.get(k) ?? (dudosas.has(clave(dep, prov)) ? null : 1) : null]
  }
  return {
    fecha_lluvia: fechaUnica(ll, 'lluvia'),
    fecha_quebradas: qs.length ? fechaUnica(qs, 'quebradas') : null,
    distritos: out,
    sin_ubicar: sinUbicar,
  }
}

/** Hasta 3 intentos. Las capas del SENAMHI vienen vacías a ratos: solo se cree que no hay nada si la tercera vez sigue igual. */
export async function pedir(url, espera = 10_000) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const json = await r.json()
      if (json.features?.length || i === 3) return json
    } catch (e) {
      if (i === 3) throw new Error(`El SENAMHI no respondió bien (${e.message})`, { cause: e })
    }
    await new Promise(s => setTimeout(s, espera * i))
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const datos = new URL('../web/datos/', import.meta.url)
  // Los ríos van aparte: si fallan, los avisos de lluvia y quebradas se publican igual y la web no dice nada de ríos.
  const [ll, qs, rios] = await Promise.all([pedir(LLUVIA), pedir(QUEBRADAS), pedir(RIOS).then(leerRios).catch(e => { console.error('OJO, sin ríos:', e.message); return null })])
  const { sin_ubicar, ...r } = calcular(ll, qs, JSON.parse(readFileSync(new URL('distritos.json', datos))))
  if (sin_ubicar.length) console.error('OJO, distritos del SENAMHI que no calzan con la lista:', sin_ubicar.join(', '))
  writeFileSync(new URL('avisos.json', datos), JSON.stringify({ obtenido_en: new Date().toISOString(), ...r, rios, sin_ubicar }))
  const c = i => Object.values(r.distritos).reduce((o, v) => (o[v[i]] = (o[v[i]] || 0) + 1, o), {})
  console.log('lluvia', r.fecha_lluvia, c(0), '| quebradas', r.fecha_quebradas, c(1), '| ríos', rios?.length ?? 'sin leer')
}
