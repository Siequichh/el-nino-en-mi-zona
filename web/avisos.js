// Qué se puede decir del aviso de una zona. Sin DOM, para poder probarlo. De dónde sale cada paso: FUENTES.md.
const HORA = 3600_000
export const COLOR = { 1: 'sin aviso', 2: 'amarillo', 3: 'naranja', 4: 'rojo' }
const LLUVIA = { 2: 'lluvia moderada', 3: 'lluvia fuerte', 4: 'lluvia extrema' }
const sinTilde = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const nombre = d => `${d[3]}, ${d[1]}`

/** Los avisos rigen de 1 p. m. a 1 p. m. de Lima (18:00 UTC). Ante la duda, dice que no se sabe. */
export function estado(a, id, ahora = Date.now()) {
  const obtenido = Date.parse(a?.obtenido_en), inicio = Date.parse(`${a?.fecha_lluvia}T18:00:00Z`)
  if (!a?.distritos || !Number.isFinite(obtenido) || !Number.isFinite(inicio)) return { tipo: 'sin-datos' }
  const vence = Math.min(inicio, a.fecha_quebradas ? Date.parse(`${a.fecha_quebradas}T18:00:00Z`) : Infinity) + 24 * HORA
  if (!(ahora < vence) || obtenido > ahora + HORA) return { tipo: 'viejo', obtenido, vence }
  const [lluvia = null, quebrada = null] = a.distritos[id] ?? []
  const nivel = Math.max(lluvia ?? 0, quebrada ?? 0)
  // Con una capa sin leer solo se puede afirmar lo malo, nunca que "no hay aviso".
  if (nivel < 2 && (lluvia === null || quebrada === null)) return { tipo: 'sin-datos', obtenido }
  return { tipo: nivel < 2 ? 'sin-aviso' : 'aviso', nivel, lluvia, quebrada, vence, obtenido }
}

const lima = t => new Date(t - 5 * HORA)
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
/** "hoy", "mañana martes" o "el martes 29", en hora de Lima. */
export function dia(t, ahora = Date.now()) {
  const n = Math.floor((t - 5 * HORA) / (24 * HORA)) - Math.floor((ahora - 5 * HORA) / (24 * HORA)), d = lima(t)
  return n === 0 ? 'hoy' : n === 1 ? `mañana ${DIAS[d.getUTCDay()]}` : n === -1 ? 'ayer' : `el ${DIAS[d.getUTCDay()]} ${d.getUTCDate()}`
}
export function reloj(t) {
  const d = lima(t), h = d.getUTCHours()
  return `${h % 12 === 1 ? 'a la' : 'a las'} ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'a.' : 'p.'} m.`.replace(':00', '')
}

/** Un río a menos de 15 km, medido hace menos de 24 h y en naranja o rojo, sube el aviso de la zona si es más grave. */
export function conRio(e, rios, ahora = Date.now()) {
  const r = (rios ?? []).filter(r => r.km < 15 && r.nivel >= 3 && ahora - Date.parse(r.medido) < 24 * HORA).sort((a, b) => b.nivel - a.nivel || a.km - b.km)[0]
  return r && 'nivel' in e && r.nivel > e.nivel ? { ...e, tipo: 'aviso', nivel: r.nivel, rio: r } : e
}

/** "Lluvia extrema y posibles huaicos en sus quebradas, hasta mañana martes a la 1 p. m." */
export function causa(e, hasta = '') {
  const plazo = hasta && `, ${hasta}`
  if (e.rio) {
    const { rio, ...sin } = e, otra = Math.max(e.lluvia ?? 0, e.quebrada ?? 0)
    return `El río ${rio.rio}, a ${Math.max(1, Math.round(rio.km))} km, ${rio.desborde ? 'puede desbordarse' : `tiene aviso ${COLOR[rio.nivel]}`}${otra >= 2 ? `. ${causa(sin, hasta)}` : ''}`
  }
  const t = [
    e.lluvia >= 2 && LLUVIA[e.lluvia],
    e.quebrada >= 2 && `posibles huaicos en sus quebradas${e.quebrada < e.nivel ? ` (aviso ${COLOR[e.quebrada]})` : ''}`,
  ].filter(Boolean).join(' y ')
  return t[0].toUpperCase() + t.slice(1) + plazo
}

export const PASOS = {
  4: ['Si vives cerca de un río o quebrada, ve con tiempo a un lugar alto y seguro.', 'Lleva la mochila, cierra el gas y baja la luz.', 'Avisa a tu familia por mensaje de texto dónde estás.'],
  3: ['No vayas a ríos, quebradas ni zonas bajas.', 'Deja la mochila junto a la puerta y carga el celular.', 'Cumple lo que indiquen Defensa Civil y la municipalidad.'],
  2: ['No cruces cauces secos ni te estaciones en ellos.', 'Revisa que tu mochila de emergencia esté completa.', 'Vuelve a mirar el aviso en la mañana y en la noche.'],
  1: ['Pregunta en tu municipalidad cuál es la zona segura más cercana.', 'Limpia el techo y las bajadas de agua.', 'Arma tu mochila de emergencia.'],
}

function km(a, b, c, d) {
  const R = Math.PI / 180
  return 12742 * Math.asin(Math.sqrt(Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2))
}
export const cercanos = (distritos, lat, lon) => distritos.filter(d => d[4] !== null).map(d => ({ d, km: km(lat, lon, d[4], d[5]) })).sort((a, b) => a.km - b.km)

/** Ríos con aviso a menos de 100 km. El agua cambia rápido: pasadas 6 horas ya no se afirma nada (null). */
export function riosCerca(a, lat, lon, ahora = Date.now()) {
  if (!a?.rios || !(ahora - Date.parse(a.obtenido_en) < 6 * HORA)) return null
  return a.rios.map(r => ({ ...r, km: km(lat, lon, r.lat, r.lon) })).filter(r => r.km < 100).sort((x, y) => x.km - y.km)
}

/** Lugares en riesgo del distrito, el más grave primero y luego el más cercano. null = no se sabe (no se leyó o es de otro día). */
export function lugaresDe(l, a, id, aqui = null) {
  if (!l?.distritos || !a || l.fecha !== (a.fecha_quebradas ?? a.fecha_lluvia)) return null
  return (l.distritos[id] ?? []).map(([tipo, nombre, nivel, lat, lon]) => ({ tipo, nombre, nivel, km: aqui && km(aqui.lat, aqui.lon, lat, lon) }))
    .sort((x, y) => y.nivel - x.nivel || (aqui ? x.km - y.km : x.nombre.localeCompare(y.nombre, 'es')))
}

// Cómo llama la gente a su zona cuando no es el nombre del distrito.
const APODOS = { 150118: 'chosica nana carapongo' }
export function buscar(distritos, texto, max = 8) {
  const q = sinTilde(texto).trim().split(/[\s,]+/).filter(Boolean)
  if (!q.length) return []
  return distritos.map(d => {
    const n = sinTilde(d[3]), todo = `${n} ${sinTilde(d[2])} ${sinTilde(d[1])} ${APODOS[d[0]] ?? ''}`
    return { d, p: !q.every(w => todo.includes(w)) ? 0 : n === q.join(' ') ? 4 : n.startsWith(q[0]) ? 3 : n.includes(q[0]) ? 2 : 1 }
  }).filter(x => x.p).sort((a, b) => b.p - a.p || a.d[3].localeCompare(b.d[3], 'es')).slice(0, max).map(x => x.d)
}

/** Recuadro del mapa. Redondeado a 0,01° (cerca de 1 km) para no revelar la posición exacta. */
export function recuadro(lat, lon, alto, proporcion) {
  const la = Math.round(lat * 100) / 100, lo = Math.round(lon * 100) / 100, ancho = alto * proporcion / Math.cos(la * Math.PI / 180)
  return [lo - ancho, la - alto, lo + ancho, la + alto]
}

export function mensaje(d, e, enlace) {
  const v = lima(e.vence), hasta = `hasta el ${DIAS[v.getUTCDay()]} ${v.getUTCDate()} ${reloj(e.vence)}`
  const cabeza = e.tipo === 'aviso'
    ? `*${nombre(d)}: aviso ${COLOR[e.nivel]} del SENAMHI*\n${causa(e, hasta)}`
    : `*${nombre(d)}: el SENAMHI no tiene aviso de lluvia ni huaicos ${hasta}*`
  return [cabeza, PASOS[e.nivel].map(p => `- ${p}`).join('\n'), '*Sal de inmediato* si el agua sube de golpe o se enturbia, si oyes un ruido como de muchos camiones o si suena la alarma.', 'Bomberos 116, Policía 105, SAMU 106', enlace].filter(Boolean).join('\n\n')
}
