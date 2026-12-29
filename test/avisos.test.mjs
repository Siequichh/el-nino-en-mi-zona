import test from 'node:test'
import assert from 'node:assert/strict'
import { calcular, dentro, nivelQuebrada, clave, leerRios, leerLugares, pedir } from '../herramientas/avisos.mjs'
const cuadro = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]]
const MOD = 'es probable la activación de quebradas de magnitud moderada', EXT = MOD.replace('moderada', 'extrema')
const R2 = 'Estar atentos a la información oficial y seguir las instrucciones de las autoridades competentes.'
const R3 = 'Revisar procedimientos de emergencia. Evitar actividades en áreas expuestas al impacto de activacion de quebradas.'
const fc = features => ({ type: 'FeatureCollection', features })
const ll = (nivel, g, fecha = '2026-12-26Z') => ({ properties: { nivel, fecha }, geometry: { type: 'Polygon', coordinates: g } })
const q = (dist, descripcion, recomendacion) => ({ properties: { fecha: '2026-12-26Z', nombdep: 'ÁNCASH', nombprov: 'X', nombdist: dist, descripcion, recomendacion } })
const D = [['1', 'Ancash', 'X', 'Uno', 2, 2], ['2', 'Ancash', 'X', 'Dos', 5, 5], ['3', 'Ancash', 'X', 'Tres', null, null]]

test('punto en polígono, con hueco', () => {
  const g = { type: 'Polygon', coordinates: [cuadro(0, 10), cuadro(4, 6)] }
  assert.ok(dentro(2, 2, g)); assert.ok(!dentro(5, 5, g)); assert.ok(!dentro(20, 2, g))
})
test('niveles de quebrada: el texto y el campo si vuelve; lo desconocido falla', () => {
  assert.equal(nivelQuebrada(q('', MOD, R2).properties), 2)
  assert.equal(nivelQuebrada(q('', MOD, R3).properties), 3)
  assert.equal(nivelQuebrada(q('', EXT, R3).properties), 4)
  assert.equal(nivelQuebrada({ nivel: 'Nivel 4' }), 4)
  assert.throws(() => nivelQuebrada(q('', MOD, 'Texto nuevo').properties))
  assert.throws(() => nivelQuebrada(q('', 'magnitud fuerte', R2).properties))
})
test('calcular: máximo por distrito, tildes, sin coordenadas = null, un nombre que no calza deja en duda a su provincia', () => {
  const r = calcular(fc([ll('Nivel 1', [cuadro(0, 10)]), ll('Nivel 3', [cuadro(1, 3)])]), fc([q('UNO', MOD, R2), q('UNO', EXT, R3), q('FANTASMA', MOD, R2)]), D)
  assert.deepEqual(r.distritos, { 1: [3, 4], 2: [1, null], 3: [null, null] })
  assert.deepEqual(r.sin_ubicar, [clave('ancash', 'x', 'fantasma')])
})
test('capas vacías o raras no se vuelven "sin aviso"', () => {
  const ok = fc([ll('Nivel 1', [cuadro(0, 10)])])
  assert.throws(() => calcular(fc([]), fc([]), D)); assert.throws(() => calcular({}, fc([]), D))
  assert.throws(() => calcular(fc([ll('Nivel 1', [cuadro(0, 10)]), ll('Nivel 2', [cuadro(0, 1)], '2026-12-20Z')]), fc([]), D))
  assert.equal(calcular(ok, fc([]), D).distritos[1][1], null)
  assert.equal(calcular(ok, fc([q('DOS', MOD, R2)]), D).distritos[1][1], 1)
})
test('lugares: uno solo sube el nivel de su distrito; sin las tres capas nadie queda "sin aviso"', () => {
  const D6 = D.map(d => ['02010' + d[0], ...d.slice(1)]), lluvia = fc([ll('Nivel 1', [cuadro(0, 10)])]), qs = fc([q('DOS', MOD, R2)])
  const l = (ubigeo, nivel, arnombre = 'PAMPA  DE LA CRUZ', fecha = '2026-12-26Z') => ({ properties: { ubigeo, nivel, arnombre, fecha, latitud: -9.123456, longitud: -77 } })
  const leer = (...fs) => leerLugares(fc(fs), 'poblado', '2026-12-26'), uno = leer(l('020101', 3), l('020101', 4), l('020102', 1))
  assert.deepEqual(uno, [['020101', 'poblado', 'Pampa de la Cruz', 4, -9.1235, -77]])
  const nivel = (id, lugares) => calcular(lluvia, qs, D6, lugares).distritos[id][1]
  assert.equal(nivel('020101', [uno, [], []]), 4); assert.equal(nivel('020103', [uno, [], []]), 1)
  assert.equal(nivel('020101', [uno, null, []]), 4); assert.equal(nivel('020102', [uno, null, []]), 2); assert.equal(nivel('020103', [uno, null, []]), null)
  assert.equal(nivel('020103', [leer(l('020199', 3))]), null, 'un ubigeo desconocido deja en duda a su provincia')
  assert.throws(() => leer(), /vacía/); assert.throws(() => leer(l('020101', 3, 'X', '2026-12-25Z')), /otro día/)
  assert.throws(() => leer(l('020101', 5))); assert.throws(() => leer(l('020101', null))); assert.throws(() => leer(l(undefined, 3)))
})
test('ríos: nombre, nivel y desborde; un color nuevo falla', () => {
  const p = { titulo: 'INCREMENTO DEL CAUDAL DEL RÍO LA LECHE - ESTACIÓN PUCHACA', nom_estacion: 'PUENTE ÑACARA', color_text: 'ROJO', latitud: '-5.1', longitud: '-80.1', fecha_hora: '2026-12-28T22:00:00Z', peligro_nivel: 'Probable desborde del río.' }
  const [r] = leerRios(fc([{ properties: p }]))
  assert.equal(r.rio, 'La Leche'); assert.equal(r.estacion, 'puente Ñacara'); assert.equal(r.nivel, 4); assert.equal(r.desborde, true)
  assert.throws(() => leerRios(fc([{ properties: { ...p, color_text: 'MORADO' } }])))
})
test('pedir: insiste si la capa viene vacía o falla, y se rinde a la tercera', async t => {
  let n = 0, respuestas
  t.mock.method(globalThis, 'fetch', async () => { const r = respuestas[n++]; if (!r) throw new Error('sin red'); return Response.json(r) })
  const probar = rs => { n = 0; respuestas = rs; return pedir('x', 0) }
  assert.equal((await probar([fc([]), null, fc([1])])).features.length, 1)
  assert.equal((await probar([fc([]), fc([]), fc([])])).features.length, 0); assert.equal(n, 3)
  await assert.rejects(probar([null, null, null]), /no respondió bien/)
})
