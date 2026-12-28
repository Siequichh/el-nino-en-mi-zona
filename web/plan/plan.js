const ESCALA = [
  ['ya', 'Salir ya', 'Si suena la alarma, el agua sube de golpe o se enturbia, o se oye un ruido como de muchos camiones', ['Vayan al punto de encuentro o a terreno alto, lejos del cauce. No esperen el aviso rojo.', 'No crucen quebradas, laderas ni tramos inundados. No regresen por cosas.', 'Solo si ya no alcanzan a salir, suban al techo o al piso más alto.']],
  ['rojo', 'Aviso rojo', '', ['Si viven cerca de un río o quebrada, salgan con tiempo.', 'Lleven la mochila, cierren el gas y bajen la luz.', 'Avisen por mensaje de texto dónde están.']],
  ['naranja', 'Aviso naranja', '', ['No vayan a ríos, quebradas ni zonas bajas.', 'Dejen la mochila junto a la puerta y carguen los celulares.', 'Decidan quién ayuda a los que demoran más en salir.']],
  ['amarillo', 'Aviso amarillo', '', ['No crucen cauces secos ni se estacionen en ellos.', 'Revisen que la mochila esté completa.']],
  ['', 'Antes', '', ['Caminen juntos al punto de encuentro, de día y de noche.', 'Limpien el techo y las bajadas de agua.']],
  ['', 'Después', '', ['No vuelvan hasta que las autoridades lo indiquen. No toquen cables caídos.']],
]
const MOCHILA = ['4 botellas de agua de medio litro', '2 latas de comida, 2 paquetes de galletas y 2 chocolates', 'Botiquín', 'Linterna, radio y pilas', 'Silbato', '2 mantas polares', 'Papel higiénico, toallas, paños húmedos y gel', 'Mascarillas y guantes', 'Bolsas, cuerda, cinta, cuchilla y encendedor', 'Plástico para piso o techo', 'Teléfonos anotados, lapicero y plumón', 'Monedas y efectivo', 'Copia de los DNI y de las llaves']
const EXTRA = { bebe: 'Leche, biberón, papilla, pañales y ropa del bebé', mayor: 'Pañales geriátricos si usa, y ropa de cambio', medicinas: 'Medicinas y receta', mascota: 'Comida, correa y agua de la mascota' }
const CLAVE = 'plan-familia', $ = id => document.getElementById(id), f = document.querySelector('form')
const el = (tag, props, ...hijos) => { const n = Object.assign(document.createElement(tag), props); n.append(...hijos); return n }
const guardar = v => { try { localStorage.setItem(CLAVE, JSON.stringify(v)) } catch { $('guardado').textContent = 'Este navegador no deja guardar. Envía o imprime el plan antes de cerrar.' } }
let tengo = new Set()

function ver() {
  const d = new FormData(f), hay = d.getAll('hay'), punto = d.get('punto').trim(), contacto = d.get('contacto').trim()
  $('v-punto').textContent = punto || '______________________________'
  $('v-contacto').textContent = contacto || '______________________________'
  const cosas = [...MOCHILA, ...hay.map(h => EXTRA[h])], faltan = cosas.filter(t => !tengo.has(t))
  // Solo se redibuja si cambia la lista: así marcar una cosa no quita el foco del teclado.
  if ($('mochila').children.length !== cosas.length || [...$('mochila').children].some((li, i) => li.textContent !== cosas[i])) {
    $('mochila').replaceChildren(...cosas.map(t => el('li', {}, el('label', {}, el('input', { type: 'checkbox', name: 'tengo', value: t, checked: tengo.has(t) }), el('span', { textContent: t })))))
  }
  $('falta').textContent = faltan.length ? `Marca lo que ya tienes. Faltan ${faltan.length} de ${cosas.length}.` : 'La mochila está completa.'
  $('enviar').href = 'https://wa.me/?text=' + encodeURIComponent([
    '*Nuestro plan si hay huaico o inundación*',
    punto && `Nos encontramos en: ${punto}`,
    contacto && `Avisamos que estamos bien a: ${contacto}`,
    `*Salimos de inmediato* ${ESCALA[0][2][0].toLowerCase()}${ESCALA[0][2].slice(1)}.`,
    'No cruzamos quebradas ni zonas inundadas.',
    faltan.length ? `Para la mochila falta:\n${faltan.map(t => `- ${t}`).join('\n')}` : 'La mochila está completa.',
    'Bomberos 116, Policía 105, SAMU 106',
  ].filter(Boolean).join('\n\n'))
  return { punto, contacto, hay, tengo: [...tengo] }
}
try {
  const g = JSON.parse(localStorage.getItem(CLAVE)) ?? {}
  f.punto.value = g.punto ?? ''; f.contacto.value = g.contacto ?? ''; tengo = new Set(g.tengo)
  for (const c of f.querySelectorAll('[name=hay]')) c.checked = !!g.hay?.includes(c.value)
} catch { /* sin datos guardados */ }
$('escala').replaceChildren(...ESCALA.map(([c, t, cuando, ps]) => el('div', {}, el('dt', { className: c }, t, el('small', { textContent: cuando })), el('dd', {}, ...ps.map(p => el('p', { textContent: p }))))))
f.oninput = ev => {
  if (ev.target.name === 'tengo') tengo[ev.target.checked ? 'add' : 'delete'](ev.target.value)
  guardar(ver())
}
f.onsubmit = ev => ev.preventDefault()
$('imprimir').onclick = () => print()
$('borrar').onclick = () => { try { localStorage.removeItem(CLAVE) } catch { /* nada que borrar */ } f.reset(); tengo.clear(); $('mochila').replaceChildren(); ver(); $('guardado').textContent = 'Datos borrados.' }
ver()
