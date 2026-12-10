# Campus Explorer

Visor 3D y tablero de espacios de un campus universitario (Discovery & Analysis · staff y faculty): modelo 3D por
niveles, plantas arquitectónicas, filtros, cifras que siguen al filtro o a la selección, Stats con drill y un
comparador de equipos por vicerrectoría o dirección.

**Publicación:** la app se comparte solo como una foto fija: un HTML de un solo archivo con la carpeta de datos dentro
(`npm run build:sharepoint`). Cargar carpeta y archivos de entrada solo se puede en desarrollo (`npm run dev`), para que
cada quien vea el mismo tablero; lo controla `CARGA_DE_ENTRADAS` en `src/io/embebido.ts`. GitHub Pages está apagado
(workflow «Pages» deshabilitado).

## Datos

La app no trae datos: ni el repositorio ni el sitio publicado llevan archivos de ningún campus. Cada equipo le da una
carpeta (local, de red o sincronizada) y la app la lee ahí mismo; nada se sube a ningún servidor.

La carpeta de proyecto lleva (solo el primer nivel; las subcarpetas se ignoran):

| Archivo | Obligatorio | Uso |
|---|---|---|
| `*.3dm` | sí | Geometría + ID (User Text «ID»); cualquier otro User Text se lee como dato anterior. Si hay varios, la app pregunta cuál usar. |
| `*.xlsx` | sí | Tablas de datos: cada una aporta una o más madres (archivo + hoja). |
| `plantas.json` | no | Plantas arquitectónicas ya procesadas. |
| `contexto.json` | no | Plano de conjunto simplificado. |
| `*.dxf` / `*.dwg` de bases | no | Contornos de edificios. |
| `campus-explorer.proyecto.json` | lo crea la app | Madres, recetas, ligas y parámetros. |

### Flujo completo

1. **Abrir carpeta.** En la bienvenida, «Abrir carpeta» (o «Reabrir …» con la última carpeta usada: el navegador pide
   confirmar el permiso con un clic). Se lee el `.3dm`. Abrir no escribe nada: el archivo de proyecto se crea (o se
   actualiza) con el primer cambio real, como crear una madre, aprobar una liga o mover un parámetro.
2. **Madre** (nivel 1). En la ventana de datos, «Nueva tabla madre»: se elige archivo y hoja, se hace clic en la fila que trae
   los nombres de las columnas y, si existe, una columna llave de fila (por ejemplo, el ID de la persona). La madre se ve
   como tabla de solo lectura y **nunca se modifica**; la app guarda una huella para avisar cuando el Excel cambie.
3. **Ramas** (nivel 2, eje Y: columnas). De una madre salen las ramas que se necesiten, cada una con las columnas que
   elijas, en el orden que elijas. Sin filtros de filas.
4. **Sub-ramas** (nivel 3, eje X: filas). De cada rama salen sub-ramas con filtros por columna como en Excel (valores con
   conteo, búsqueda, «(vacías)») y «Ocultar filas» sobre la selección. Muestra «N de M filas».
5. **Ligas** (nivel 4). Cada sub-rama puede tener una liga, que la pega a la geometría y dice en qué capa escribe. Las
   capas nunca se mezclan:
   - **Por ID → capa «Espacios»** (características del espacio). Una columna de la sub-rama se liga al ID de la geometría,
     con una tabla de normalización que la app propone (los valores se comparan como texto recortado; propone parejas
     sin distinguir mayúsculas ni acentos, como `Edificio A` → `A` o `3` → `N3`) y que puedes corregir. Si varias filas
     traen el mismo ID y difieren, es un **conflicto** que resuelves tú: eliges un valor por caso
     o «el más frecuente» para todos los casos iguales. También se pregunta cuando el dato anterior del `.3dm` difiere
     (conservar anterior / usar nuevo). Los ID repetidos en el modelo se avisan y ambas geometrías reciben los datos.
     `Edificio`, `Nivel` e `ID` nunca se escriben desde el Excel: ubican cada espacio y son la llave con que «Empleados»
     cuenta personas, así que se corrigen en el `.3dm`.
   - **Por Edificio + Nivel → capa «Empleados»** (personas contadas por edificio y nivel). Varias columnas se ligan a
     propiedades de la geometría, con su normalización (misma tabla propuesta). Una fila marcada como **flotante** (por el valor que elijas en una
     columna de tipo de uso) solo suma a su nivel. Una **llave granular** opcional (por ejemplo, un número de espacio)
     además incrusta la fila en ese espacio, siempre distinguida del total del nivel. Una fila puede asignarse a varios
     espacios si lo indicas. Varias sub-ramas pueden alimentar la misma capa: cada fila cuenta una sola vez y el
     desglose muestra cada sub-rama. Aprobar una liga vuelve a contar toda la capa: si otra sub-rama de la capa cambió
     desde su aprobación, el asistente la nombra y pide confirmación antes de contarla con sus datos de hoy.
6. **Aprobación por etapas.** El asistente avanza por etapas con «Siguiente» y «Atrás»; «Cancelar» cierra sin cambiar
   nada: Llaves → Vista previa (ligadas y faltantes, y por qué; lista y visor 3D de lo que faltó) → Conflictos (por ID) o
   Varios espacios (conteo) → Aprobar. Hay un solo «Aprobar», al final. Nada se aplica sin que lo veas y lo apruebes; la
   aprobación queda con fecha y autor.
7. **Deshacer.** `Ctrl+Z` regresa un paso y `Ctrl+Y` (o `Ctrl+Shift+Z`) lo rehace, en todo lo anterior. Dentro de un asistente,
   `Ctrl+Z` retrocede un paso. La pila vive en memoria y se pierde al recargar la página.

**Liga desactualizada.** Si el Excel o el modelo cambian después de aprobar una liga, el tablero sigue con lo aprobado y
la app avisa en una barra («N filas nuevas, M que ya no están…») con «Revisar», que reabre el asistente con las decisiones
previas. Las recetas no se rehacen a mano: guardan columnas, filtros y llaves de fila, nunca copias de datos. Si a un
Excel nuevo le cambian o quitan columnas, la receta marca las que faltan y nada se rompe.

En la capa «Empleados» también se avisa cuando el conteo vigente ya no cuadra: se borró una sub-rama (o su liga) que
alimentaba la capa (sus personas salen del tablero de inmediato), o un `.3dm` nuevo ya no tiene un edificio y nivel que
el conteo usa. Sus ligas se marcan desactualizadas hasta volver a aprobar una. Las personas de niveles que ya no existen
en el modelo no entran a ninguna cifra, y la app dice cuántas son junto a «Personas» y en el panel «Empleados».

Sin una liga aprobada a «Espacios», el tablero usa el User Text del `.3dm`, como antes. «Exportar User Text a Excel» (panel
«Carpeta») crea un `.xlsx` en la carpeta con esos datos, para quien quiera arrancar una tabla de espacios desde el modelo.

### Archivo de proyecto

`campus-explorer.proyecto.json` vive en la carpeta, así que **lo comparte todo el equipo** con la carpeta. Es JSON con
sangría de 2 espacios, `"version": 1`, y lleva:

- `modelo`: nombre del `.3dm` elegido y su huella.
- `madres`: archivo, hoja, fila de encabezados, columna llave de fila y huella.
- `ramas`: madre y columnas incluidas.
- `subramas`: rama, filtros por columna y `filasOcultas` (solo llaves de fila).
- `capas`: «Espacios» (características) y «Empleados» (conteo).
- `ligas`: sub-rama, capa, tipo (`id` o `propiedades`), llaves con su normalización, llave granular, roles de columna,
  decisiones de conflictos, asignaciones a varios espacios y el resultado aprobado (fecha, autor, huella de los datos,
  llaves de las filas). El resultado de una liga de conteo guarda conteos y llaves de fila, no valores de las filas.
- `parametros`: los de la calculadora.
- `revision`: contador, fecha y autor de la última escritura (el nombre que se usa al aprobar en ese navegador).

Se guarda solo, con un retardo corto, después de cada cambio (abrir la carpeta no cuenta como cambio), y la barra
superior muestra el estado («Guardado», «Guardando…», «Solo lectura», «Error al guardar», «Sin guardar: cambio
externo»). Una escritura que falla a medias se descarta y el archivo anterior queda intacto. **Si otra persona guardó el
archivo mientras lo tenías abierto, la app no lo sobrescribe**: muestra «Sin guardar: cambio externo», avisa y
ofrece «Recargar su versión» o «Guardar la mía como copia» (queda como `campus-explorer.proyecto (copia AAAA-MM-DD HHMM).json`
al lado, sin tocar el del equipo). No hay edición simultánea en tiempo real.

### Navegadores

| Navegador | Carpeta |
|---|---|
| Chrome y Edge | Lectura y escritura (File System Access API). La carpeta se recuerda entre visitas; solo hay que confirmar el permiso. En rutas de red se navega hasta la carpeta en el diálogo del sistema. |
| Otros (Firefox, Safari) | Solo lectura: «Elegir carpeta (solo lectura)» sube la carpeta al navegador sin enviarla a ningún lado. Se puede revisar todo, pero no se guarda el proyecto, y la app lo dice. |

Si al reabrir no se concede el permiso de escritura, la carpeta abre en solo lectura. Una carpeta que el sistema no deja
escribir (por ejemplo, una carpeta de red de solo lectura abierta con «Abrir carpeta») abre normal, porque el navegador
no lo sabe de antemano: al intentar el primer guardado la app pasa a «Solo lectura», lo explica y no vuelve a intentar.
Los cambios se quedan en esa pestaña.

### Producir `plantas.json` y `contexto.json`

Los scripts de `scripts/plantas/` (código sin datos) los generan desde los DWG de plantas y de conjunto; quien prepara
la carpeta los corre una vez. Necesitan Node 22.18+ (corre los `.ts` directamente; en versiones anteriores de Node 22,
con `--experimental-strip-types`) y, junto al repo, una carpeta local `_entrada/` con el modelo y las
bases (`campus.3dm`, `edificios_base.dxf`; ver `scripts/plantas/entrada.ts`), que no se versiona.

```sh
node scripts/plantas/armar.ts [carpeta_dwg=_planos_dwg] [--forzar]   # → _entrada/plantas.json
node scripts/plantas/contexto.ts [conjunto.dwg=_planos_dwg/conjunto.dwg]  # → _entrada/contexto.json
```

Copia los dos `.json` resultantes a la carpeta de proyecto.

## Correrla

```sh
npm ci
npm run dev        # servidor de desarrollo
npm run build      # sitio estático en dist/
node scripts/verificar-build.mjs dist   # falla si el build lleva datos o archivos de más de 15 MB
npm run typecheck  # tsc sin emitir
npm test           # pruebas del motor con datos sintéticos
```

### Modo de desarrollo con carpeta

Para probar sin el diálogo nativo de carpetas, arranca Vite apuntando a una carpeta de prueba (fuera del repo) y abre
`?carpeta=dev`:

```sh
CAMPUS_CARPETA=/ruta/a/la/carpeta npm run dev      # PowerShell: $env:CAMPUS_CARPETA = 'C:\ruta'; npm run dev
# http://localhost:5173/?carpeta=dev
```

El plugin que sirve la carpeta existe solo en `npm run dev` (`apply: 'serve'`): no entra al build. Solo lee el primer nivel
y solo escribe archivos `.json` y el `.xlsx` de «Exportar User Text».

## Estructura

- `src/engine/`: reglas de puestos, métricas (KPIs con su fórmula), jerarquías y parámetros; `src/engine/datos/`: recetas (madre, rama, sub-rama), ligas por ID y por propiedades, normalización, capas e historial.
- `src/io/`: la carpeta (navegador, memoria y desarrollo), el archivo de proyecto y los lectores de .3dm, .xlsx, .dxf/.dwg, plantas y contexto.
- `src/views/`: barra de filtros, franja de cifras, visor 3D (react-three-fiber), planta 2D, ficha, Stats y comparador.
- `scripts/plantas/`: extracción y alineación de las plantas desde los DWG (necesita los archivos de origen).
- `scripts/verificar-build.mjs`: revisa que `dist/` no lleve datos.
