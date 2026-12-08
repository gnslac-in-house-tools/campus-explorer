# Campus Explorer

Visor 3D y tablero de espacios de un campus universitario (Discovery & Analysis · staff y faculty): modelo 3D por
niveles, plantas arquitectónicas, filtros, cifras que siguen al filtro o a la selección, Stats con drill y un
comparador de equipos por vicerrectoría o dirección.

**App en línea:** https://gnslac-in-house-tools.github.io/campus-explorer/

## Datos

La app no trae datos: ni el repositorio ni el sitio publicado llevan archivos de ningún campus. Cada usuario pone los
suyos desde su propia carpeta, que se queda en su equipo o en su red.

La carpeta de proyecto lleva (solo el primer nivel):

| Archivo | Obligatorio | Uso |
|---|---|---|
| `*.3dm` | sí | Geometría + ID (User Text «ID»); otro User Text = dato anterior. |
| `*.xlsx` / `*.xls` | sí | Tablas de datos (madres): archivo + hoja. |
| `plantas.json` | no | Plantas arquitectónicas ya procesadas. |
| `contexto.json` | no | Plano de conjunto simplificado. |
| `*.dxf` / `*.dwg` de bases | no | Contornos de edificios. |
| `campus-explorer.proyecto.json` | lo crea la app | Madres, recetas, ligas y parámetros. |

Mientras llega la lectura de carpeta, los archivos se cargan a mano desde «Fuentes de datos» (o arrastrándolos sobre la
ventana) y se guardan en el navegador.

### Producir `plantas.json` y `contexto.json`

Los scripts de `scripts/plantas/` (código sin datos) los generan desde los DWG de plantas y de conjunto; quien prepara
la carpeta los corre una vez. Necesitan Node 22+ y, junto al repo, una carpeta local `_entrada/` con el modelo y las
bases (`campus.3dm`, `edificios_base.dxf`; ver `scripts/plantas/entrada.ts`), que no se versiona.

```sh
node scripts/plantas/armar.ts [carpeta_dwg=_planos_dwg] [--forzar]   # → _entrada/plantas.json
node scripts/plantas/contexto.ts [conjunto.dwg]                      # → _entrada/contexto.json
```

Copia los dos `.json` resultantes a la carpeta de proyecto.

## Correrla

```sh
npm ci
npm run dev        # servidor de desarrollo
npm run build      # sitio estático en dist/
node scripts/verificar-build.mjs dist   # falla si el build lleva datos o archivos de más de 15 MB
```

`npm test` corre las pruebas del motor con datos sintéticos.

## Estructura

- `src/engine/`: reglas de puestos, métricas (KPIs con su fórmula), jerarquías y parámetros.
- `src/io/`: lectores de .3dm, .xlsx, .dxf/.dwg y de las plantas y el contexto.
- `src/views/`: barra de filtros, franja de cifras, visor 3D (react-three-fiber), planta 2D, ficha, Stats y comparador.
- `scripts/plantas/`: extracción y alineación de las plantas desde los DWG (necesita los archivos de origen).
- `scripts/verificar-build.mjs`: revisa que `dist/` no lleve datos.
