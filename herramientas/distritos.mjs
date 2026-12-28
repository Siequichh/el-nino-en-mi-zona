// Convierte ubigeo_distrito.csv (github.com/jmcastagnetto/ubigeo-peru-aumentado, MIT) en web/datos/distritos.json
// Uso: node herramientas/distritos.mjs ruta/ubigeo_distrito.csv
import { readFileSync, writeFileSync } from 'node:fs'
const [cab, ...filas] = readFileSync(process.argv[2], 'utf8')
  .replace(/"([^"]*)"/g, (_, t) => t.replace(/[\r\n,]+/g, ' ').replace(/ +/g, ' ')) // hay nombres partidos en dos líneas
  .replace('NA,170107,MOQUEGUA', '180107,170107,MOQUEGUA') // San Antonio: al CSV le falta el código INEI
  .trim().split(/\r?\n/)
// Basta separar por comas: ninguna columna usada trae comas entre comillas (se valida abajo)
const col = Object.fromEntries(cab.split(',').map((c, i) => [c, i]))
const menores = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y'])
const nombre = s => s.toLowerCase().split(' ').map((p, i) => i && menores.has(p) ? p : p.replace(/(^|-)\p{L}/gu, m => m.toUpperCase())).join(' ')
const out = []
for (const f of filas) {
  const v = f.split(',')
  const id = v[col.inei], lat = +v[col.latitude], lon = +v[col.longitude]
  if (!/^\d{6}$/.test(id)) { console.error('omitido (sin código INEI):', f.slice(0, 80)); continue }
  const ok = v[col.latitude] && lat < 0.1 && lat > -18.5 && lon < -68 && lon > -81.5
  if (!ok) console.error('sin coordenadas válidas:', f.slice(0, 80))
  out.push([id, nombre(v[col.departamento]), nombre(v[col.provincia]), nombre(v[col.distrito]), ok ? +lat.toFixed(4) : null, ok ? +lon.toFixed(4) : null])
}
out.sort((a, b) => a[0].localeCompare(b[0]))
writeFileSync(new URL('../web/datos/distritos.json', import.meta.url), JSON.stringify(out))
console.log(out.length, 'distritos')
