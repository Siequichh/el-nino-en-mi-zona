import test from 'node:test'
import assert from 'node:assert/strict'
import { calcular, dentro, nivelQuebrada, clave, leerRios, pedir } from '../herramientas/avisos.mjs'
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
