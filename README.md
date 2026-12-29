# El Niño en mi zona

**¿Hay aviso de lluvia o huaicos en tu zona?** Escribe tu distrito y mira qué anuncia el SENAMHI, hasta cuándo y qué hacer ahora.

**Ábrela aquí: https://siequichh.github.io/el-nino-en-mi-zona/**

![Aviso rojo en Chulucanas, Piura, con el mapa de quebradas y los pasos a seguir](docs/captura.png)

- Mapa en vivo del SENAMHI, con huaicos, lluvia y ríos con aviso.
- Lista de poblados, colegios y establecimientos de salud en riesgo en tu distrito, según el SENAMHI.
- Botón para escuchar el aviso y otro para enviarlo por WhatsApp.
- Plan familiar, a la vista en la misma página, para llenar, enviar o imprimir.
- Se puede abrir sin internet después de la primera visita.
- Sin cuentas ni anuncios. Lo que escribes se queda en tu celular.

> **No predice huaicos y no reemplaza a INDECI, al SENAMHI ni a tu municipalidad.** La hizo un ciudadano, no el Estado. Defensa Civil no ha revisado los pasos; [aquí está de dónde sale cada uno](FUENTES.md).

## Correrla en tu PC

Necesitas Node 22 o superior. No hay nada que instalar.

```bash
npm run avisos   # lee los avisos vigentes del SENAMHI
npm run dev      # abre http://localhost:3000
npm test         # pruebas; usa Edge o Chrome
```

Está hecha en HTML, CSS y JavaScript, sin dependencias. La página está en `web/` y el lector de avisos en `herramientas/`. GitHub Actions lee los avisos varias veces por hora y publica la página.

## Lo que conviene saber

- El color es el más alto del distrito. El mapa muestra qué partes tienen quebradas peligrosas.
- La lluvia se mira en la capital del distrito. En 19 distritos sin coordenadas no se sabe.
- La capa de quebradas del SENAMHI ya no trae el nivel, así que se deduce de su texto. Si el texto cambia, la lectura falla en vez de adivinar.
- La capa de quebradas por distrito se queda corta, sobre todo en distritos nuevos. Por eso un solo lugar en riesgo sube el color de su distrito.
- La lista de lugares no es completa: que un lugar no salga no significa que sea seguro. Si no se pudo leer, ningún distrito dice "Sin aviso".
- Si un dato falta o ya venció, la página lo dice. Nunca muestra "Sin aviso" por falta de datos.
- Un río en naranja o rojo a menos de 15 km sube el aviso de la zona. Esa distancia la elegimos nosotros.
- No muestra huaicos ya ocurridos ni avisos de los próximos días.

Los datos salen de los [servicios espaciales de acceso libre del SENAMHI](https://observatorio.senamhi.gob.pe/investigadores/interoperabilidad/servicios-espaciales). No uses `servicios.senamhi.gob.pe`, que es interno de su web.

¿Encontraste un error en tu distrito o en un paso? Abre un *issue*.

## Créditos

Avisos y mapa: SENAMHI. Pasos: INDECI, *Plan Familiar de Emergencia*, 2017. Distritos: [ubigeo-peru-aumentado](https://github.com/jmcastagnetto/ubigeo-peru-aumentado) (MIT, Jesús M. Castagnetto). Cómo leer las capas del SENAMHI: [avisos-pe](https://github.com/osrcmap/avisos-pe). Letra: Archivo (OFL). Código: MIT.
