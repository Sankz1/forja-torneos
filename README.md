# Liga Commander

App web para llevar una liga de Commander desde un solo dispositivo: jugadores, mesas de 3 o 4, resultados sellados, ajustes de puntos con motivo, historial y la tabla exportable como imagen.

## Reglas

- Mesas de mínimo 3 y máximo 4 jugadores (se prefieren las de 4).
- Puntos por puesto: 1.º 4, 2.º 3, 3.º 2, 4.º 1.
- Rondas siguientes (cuando terminan todas las mesas): en la liga, por la ronda anterior: todos los 1.º, luego los 2.º, 3.º y 4.º; dentro de cada puesto, según qué mesa terminó antes. Se reparte en cascada (4 por mesa). En el día casual, por la tabla del día.
- Un resultado sellado no se edita ni se borra. Las correcciones son ajustes individuales con motivo, visibles en el historial.
- Antes de registrar jugadores se elige cuántas fechas tiene la liga (se puede ampliar, no recortar).
- Cada día se abre como **día de liga** (suma a la liga) o **día casual** (tabla propia del día, no gasta fechas).
- Ronda 1 de la primera fecha de liga: sorteo. Ronda 1 de las fechas siguientes: por la tabla de la liga.
- Empate en un corte: mesas ganadas y luego sorteo; quien pierde encabeza la mesa siguiente. Los jugadores nuevos van a las últimas mesas.
- El menú **Liga | Casual | 2vs2** de arriba cambia toda la app entre la liga, los días casuales y la liga 2vs2.

### 2vs2

- Modo aparte, con su propia liga (varias fechas), tabla e historial. Puede estar activa a la vez que la liga normal.
- Mesas de dos parejas. Si sobran 2 jugadores, juegan un 1vs1; si sobran 3, juegan una mesa todos contra todos (orden de llegada, puntos de la liga normal: 4, 3, 2); si sobra 1, queda en BYE: no juega y suma 4 como partida ganada. Con solo 3 jugadores se juega esa mesa de 3. El BYE rota: lo recibe quien menos BYE ha tenido en el día.
- Las parejas se sortean en cada mesa, en cada ronda.
- Rondas 1 y 2 de cada fecha: sorteo. Desde la ronda 3: los ganadores de la ronda anterior juntos (según qué mesa terminó antes), luego quien tuvo BYE, luego los demás.
- Puntos individuales: cada jugador de la pareja ganadora suma 4; cada uno de la perdedora, 1. Empate: 2 a todos. El 1vs1 da lo mismo.
- **Salir de un día:** pausarlo (queda abierto y se retoma después; puede haber una fecha de liga y un día casual abiertos a la vez) o cerrarlo ya (las mesas sin sellar se descartan y quedan anotadas).
- **Cancelar la liga:** archivarla (sin campeón, con su historial) y empezar otra desde 0, o borrarla del dispositivo escribiendo BORRAR.

## Datos en la nube (Firebase)

Con Firebase, la liga se guarda en Firestore y se ve igual en todos los equipos, en vivo. Cualquiera con el enlace ve las mesas, la tabla y el historial sin iniciar sesión. Solo los organizadores, con **nick y contraseña**, registran.

1. En https://console.firebase.google.com crea un proyecto.
2. **Authentication > Sign-in method:** activa **Correo electrónico/contraseña** (sin el enlace por correo).
3. **Firestore Database:** créala (modo producción). En **Reglas**, pega el contenido de `firestore.rules` y publica.
4. **Configuración del proyecto > Tus apps > Web (</>):** registra la app y copia el objeto `firebaseConfig` en `src/firebase-config.js`.
5. Publica. La primera vez, la app pide crear la cuenta del dueño (nick y contraseña). Desde el botón redondo de arriba, el dueño agrega organizadores con su nick y una contraseña.

Notas:
- Por debajo, cada nick es un usuario de Firebase con el correo interno `nick@liga-commander.app`; nadie lo ve.
- Para cambiar una contraseña olvidada: en Firebase > Authentication borra ese usuario y el dueño lo vuelve a agregar.
- Si `firebaseConfig` es `null`, la app guarda solo en el navegador (IndexedDB).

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
