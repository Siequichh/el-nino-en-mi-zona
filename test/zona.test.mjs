import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { estado, conRio, causa, dia, reloj, buscar, cercanos, riosCerca, lugaresDe, recuadro, mensaje } from '../web/avisos.js'
const ds = JSON.parse(readFileSync(new URL('../web/datos/distritos.json', import.meta.url)))
const T = Date.parse('2026-12-28T22:41:00Z') // 5:41 p. m. en Lima
const base = { obtenido_en: '2026-12-28T22:00:00Z', fecha_lluvia: '2026-12-28', fecha_quebradas: '2026-12-28', distritos: { a: [2, 4], b: [1, 1], c: [null, 1], d: [null, 3] } }
test('nivel: gana el más alto; "sin aviso" exige las dos capas', () => {
  assert.equal(estado(base, 'a', T).nivel, 4); assert.equal(estado(base, 'b', T).tipo, 'sin-aviso')
  assert.equal(estado(base, 'c', T).tipo, 'sin-datos'); assert.equal(estado(base, 'd', T).nivel, 3); assert.equal(estado(base, 'zz', T).tipo, 'sin-datos')
  for (const x of [null, {}, { distritos: {} }]) assert.equal(estado(x, 'a', T).tipo, 'sin-datos')
})
test('vale hasta la 1 p. m. del día siguiente y ni un minuto más', () => {
  const fin = Date.parse('2026-12-29T18:00:00Z')
  assert.equal(estado(base, 'a', fin - 1).tipo, 'aviso'); assert.equal(estado(base, 'a', fin).tipo, 'viejo')
  assert.equal(estado(base, 'a', fin).vence, fin)
  assert.equal(estado({ ...base, fecha_quebradas: '2026-12-27' }, 'a', T).tipo, 'viejo')
  assert.equal(estado({ ...base, obtenido_en: '2026-12-30T00:00:00Z' }, 'a', T).tipo, 'viejo')
})
test('texto y fechas en hora de Lima', () => {
  const e = estado(base, 'a', T)
  assert.equal(causa(e), 'Lluvia moderada y posibles huaicos en sus quebradas')
  assert.equal(causa({ nivel: 4, lluvia: 4, quebrada: 2 }), 'Lluvia extrema y posibles huaicos en sus quebradas (aviso amarillo)')
  assert.equal(`${dia(e.vence, T)} ${reloj(e.vence)}`, 'mañana martes a la 1 p. m.'); assert.equal(reloj(T), 'a las 5:41 p. m.')
  assert.equal(dia(Date.parse('2026-12-29T03:00:00Z'), T), 'hoy')
  assert.match(mensaje(ds[0], e, ''), /aviso rojo del SENAMHI[^]*hasta el martes 29 a la 1 p. m.[^]*116/)
})
test('un río grave y cercano nunca queda tapado por "Sin aviso"', () => {
  const r = { rio: 'Piura', km: 2, nivel: 4, desborde: true, medido: '2026-12-28T20:00:00Z' }, sin = estado(base, 'b', T)
  const e = conRio(sin, [r], T); assert.equal(e.tipo, 'aviso'); assert.equal(e.nivel, 4); assert.equal(causa(e, 'hasta hoy'), 'El río Piura, a 2 km, puede desbordarse')
  assert.equal(conRio(sin, [{ ...r, km: 30 }], T), sin); assert.equal(conRio(sin, [{ ...r, medido: '2026-12-23T20:00:00Z' }], T), sin); assert.equal(conRio(sin, null, T), sin)
  assert.equal(causa(conRio(estado(base, 'd', T), [r], T), 'hasta hoy'), 'El río Piura, a 2 km, puede desbordarse. Posibles huaicos en sus quebradas (aviso naranja), hasta hoy')
  assert.equal(conRio({ tipo: 'viejo' }, [r], T).tipo, 'viejo')
})
test('buscar sin tildes y por provincia', () => {
  assert.equal(buscar(ds, 'chulucanas')[0][0], '200401'); assert.equal(buscar(ds, 'lurigancho')[0][0], '150118')
  assert.equal(buscar(ds, 'Chosica')[0][0], '150118')
  assert.ok(buscar(ds, 'miraflores arequipa').every(d => d[1] === 'Arequipa')); assert.deepEqual(buscar(ds, '  '), []); assert.deepEqual(buscar(ds, 'xyzzy'), [])
})
test('cerca: distancias, ríos caducan a las 6 horas, el mapa no lleva la posición exacta', () => {
  const c = cercanos(ds, -5.0972, -80.1603); assert.equal(c[0].d[3], 'Chulucanas'); assert.ok(Math.abs(c[1].km - 15) < 1)
  const a = { ...base, rios: [{ rio: 'Piura', lat: -5.11, lon: -80.17, nivel: 3 }, { rio: 'Lejos', lat: -12, lon: -77, nivel: 4 }] }
  assert.deepEqual(riosCerca(a, -5.1, -80.16, T).map(r => r.rio), ['Piura']); assert.equal(riosCerca(a, -5.1, -80.16, T + 6 * 3600_000), null)
  const [x0, y0, x1, y1] = recuadro(-5.09721, -80.16034, .3, 1); assert.equal(((y0 + y1) / 2).toFixed(5), '-5.10000'); assert.equal(((x0 + x1) / 2).toFixed(5), '-80.16000')
})
test('lugares: primero el más grave y luego el más cercano; de otro día o sin leer = null', () => {
  const l = { fecha: '2026-12-28', faltan: [], distritos: { a: [['colegio', 'Lejos', 3, -6, -80], ['salud', 'Cerca', 3, -5.1, -80], ['poblado', 'Grave', 4, -9, -80]] } }
  assert.deepEqual(lugaresDe(l, base, 'a', { lat: -5, lon: -80 }).map(x => x.nombre), ['Grave', 'Cerca', 'Lejos'])
  assert.equal(lugaresDe(l, base, 'a')[0].km, null); assert.deepEqual(lugaresDe(l, base, 'b'), [])
  assert.equal(lugaresDe({ ...l, fecha: '2026-12-27' }, base, 'a'), null); assert.equal(lugaresDe(false, base, 'a'), null); assert.equal(lugaresDe(l, null, 'a'), null)
})
test('el service worker guarda archivos que existen', () => {
  const sw = readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8')
  for (const f of JSON.parse(/ARCHIVOS = (\[.*?\])/s.exec(sw)[1].replaceAll("'", '"'))) assert.ok(existsSync(new URL('../web/' + f, import.meta.url)), f)
})
