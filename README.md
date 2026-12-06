# Liga Commander

App web para llevar una liga de Commander desde un solo dispositivo: jugadores, mesas de 3 o 4, resultados sellados, ajustes de puntos con motivo, historial y la tabla exportable como imagen.

## Reglas

- Mesas de mínimo 3 y máximo 4 jugadores (se prefieren las de 4).
- Puntos por puesto: 1.º 4, 2.º 3, 3.º 2, 4.º 1.
- Rondas siguientes: cuando terminan todas las mesas, se sienta por la tabla de la liga (los cuatro primeros en la mesa 1…).
- Un resultado sellado no se edita ni se borra. Las correcciones son ajustes individuales con motivo, visibles en el historial.
- Antes de registrar jugadores se elige cuántas fechas tiene la liga (se puede ampliar, no recortar).
- Cada día se abre como **día de liga** (suma a la liga) o **día casual** (tabla propia del día, no gasta fechas).
- Ronda 1 de la primera fecha de liga: sorteo. Ronda 1 de las fechas siguientes: por la tabla de la liga.
- Empate en un corte: mesas ganadas y luego sorteo; quien pierde encabeza la mesa siguiente. Los jugadores nuevos van a las últimas mesas.
- El menú **Liga | Casual** de arriba cambia toda la app entre la liga y los días casuales.
- **Salir de un día:** pausarlo (queda abierto y se retoma después; puede haber una fecha de liga y un día casual abiertos a la vez) o cerrarlo ya (las mesas sin sellar se descartan y quedan anotadas).
- **Cancelar la liga:** archivarla (sin campeón, con su historial) y empezar otra desde 0, o borrarla del dispositivo escribiendo BORRAR.

## Datos

Todo se guarda en el navegador (IndexedDB) del dispositivo que se usa. Descarga una copia de seguridad desde **Historial** después de cada fecha.

## Desarrollo

```sh
npm install
npm run dev      # servidor local
npm test         # pruebas de la lógica de la liga
npm run build    # genera dist/
```

Abre `?demo` para ver la app con datos de ejemplo (no se guardan).

## Publicación

El workflow `.github/workflows/pages.yml` publica en GitHub Pages en cada push a `main`. En el repositorio: Settings → Pages → Source: **GitHub Actions**.
