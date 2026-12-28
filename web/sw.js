// Guarda la app para abrirla sin internet. Primero la red (4 s), si no la copia guardada.
const CACHE = 'avisos-v2'
const ARCHIVOS = ['./', 'estilo.css', 'app.js', 'avisos.js', 'plan/', 'plan/plan.js', 'plan/plan.css', 'icono.svg', 'manifest.webmanifest', 'fonts/archivo.woff2', 'datos/distritos.json', 'datos/avisos.json']
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('avisos-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith((async () => {
    const c = await caches.open(CACHE)
    const red = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r })
    red.catch(() => {})
    const guardada = await c.match(e.request, { ignoreSearch: true })
    if (!guardada) return red
    return Promise.race([red.then(r => r.ok ? r : guardada, () => guardada), new Promise(s => setTimeout(s, 4000, guardada))])
  })())
})
