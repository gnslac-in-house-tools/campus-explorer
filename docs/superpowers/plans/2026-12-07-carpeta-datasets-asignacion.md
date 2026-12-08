# Campus Explorer vacío con carpeta, datasets en cuatro niveles y ligas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convertir `campus-explorer` en una app pública vacía que abre una carpeta, lee el `.3dm` y un Excel, arma
subconjuntos por recetas (madre → columnas → filas → liga) y los liga a la geometría en dos capas separadas
(«Espacios» por ID, «Empleados» por edificio + nivel), guardando todo en un archivo de proyecto en la carpeta.

**Architecture:** El motor nuevo vive en `src/engine/datos/` y es puro (tablas de texto + recetas → resultados), probado
con vitest y datos sintéticos. El acceso a la carpeta se abstrae en una interfaz `Carpeta` con tres implementaciones
(File System Access, `<input webkitdirectory>` de solo lectura, y una de desarrollo servida por Vite para pruebas
automáticas en el navegador). Un store de zustand nuevo (`src/state/proyecto.ts`) guarda carpeta, proyecto con
historial (deshacer/rehacer) y tablas leídas; el store actual (`src/state/store.ts`) deja de leer `_entrada/` y el HTML
horneado y arma su `Dataset` desde la carpeta y las capas aprobadas.

**Tech Stack:** React 19, TypeScript 6, Vite 8, zustand 5, three / react-three-fiber, rhino3dm (CDN), SheetJS `xlsx`,
vitest 5 (entorno node), Tailwind 3.

**Spec:** `docs/superpowers/specs/2026-12-07-carpeta-datasets-asignacion-design.md` (léelo antes de cada fase).

## Global Constraints

- Ningún dato del cliente en el repo, su historial ni el build: nada de `.3dm`, `.xlsx`, `.dwg`, `plantas.json`,
  `contexto.json`, `datos/`, `_entrada/`, nombres reales de edificios ni de personas. Las pruebas usan datos sintéticos.
- La carpeta de verificación manual vive **fuera** del repo: `C:\dev\campus-datos-prueba\` (ver Tarea 0).
- Archivo de proyecto: `campus-explorer.proyecto.json`, JSON con sangría de 2 espacios, `"version": 1`.
- Navegadores con escritura: Chrome y Edge (`showDirectoryPicker`). Otros: solo lectura, con aviso.
- Toda la interfaz y los mensajes de error en español de México, con acentos.
- Todas las celdas de Excel se leen como **texto mostrado** (`sheet_to_json(..., { header: 1, raw: false, defval: '' })`),
  con `trim()`. Nunca números crudos (se perderían ceros: `5100.10`).
- Los niveles de recetas son exactamente cuatro: madre, rama (columnas), sub-rama (filas), liga.
- Las capas no se mezclan: una liga de conteo nunca escribe características y viceversa.
- La madre nunca se modifica; las recetas no guardan copias de filas (solo llaves de fila en `filasOcultas` y en el
  resultado aprobado).
- Mensajes de commit en español; cada commit termina con la línea
  `Claude-Session: https://claude.ai/code/session_01K75ASiqJUNk94ckvk2NNNn`.
- Comandos de verificación: `npm test` (vitest), `npm run typecheck`, `npm run build`.

## Review Focus

1. **Otra persona guardó el proyecto mientras yo lo tenía abierto** → no se sobrescribe; aviso con «Recargar su
   versión» / «Guardar la mía como copia». Prueba en Tarea 4 (`guardarProyecto` con fecha cambiada).
2. **El Excel nuevo trae columnas renombradas o quitadas** → la receta marca las columnas faltantes y la sub-rama muestra
   aviso; nada truena. Prueba en Tarea 6 (`aplicarRama` con columna inexistente).
3. **Valores con tipos o espacios distintos** (`1` vs `'1'`, `' Edificio 6 '`, `Sótano` vs `Sotano`, `5100.10`) → se
   comparan como texto recortado y la normalización propuesta los empareja. Prueba en Tareas 6 (`leerTabla`) y 9 (`normalizar`).
4. **Carpeta de red de solo lectura o permiso perdido al reabrir** → la app abre en solo lectura y lo dice; no intenta
   escribir. Prueba en Tarea 3 (`carpetaEnMemoria(..., false)` + `guardarProyecto` → `motivo: 'solo-lectura'`).
5. **ID repetido en el modelo** (dos geometrías con el mismo ID) → ambas reciben las características y la vista previa
   las lista en `duplicadosModelo`. Prueba en Tarea 9.

---

## Fase 0 — Repo público vacío

### Task 0: Carpeta de verificación (fuera del repo)

No es código; deja lista la carpeta que se usa para verificar en el navegador en las fases 1–4.

- [ ] **Paso 1:** Abrir `C:\dev\campus-datos-prueba\VERIFICACION.md` (fuera del repo; lo dejó la sesión de diseño). Ahí
  están el origen de cada archivo, los términos prohibidos y las cifras esperadas con los datos reales.
- [ ] **Paso 2:** Copiar a `C:\dev\campus-datos-prueba\` los archivos que lista `VERIFICACION.md` (el `.3dm`, `plantas.json`,
  `contexto.json`, la base `.dxf` y el Excel de personas). Si el Excel ya no está en la ruta indicada, pedírselo al usuario.
- [ ] **Paso 3:** Verificar que `git -C C:\dev\campus-explorer status` no ve nada de esa carpeta.

### Task 1: Quitar datos horneados, modo SharePoint y lectura de `_entrada/`

**Files:**
- Delete: `datos/campus.b64`, `scripts/hornear-datos.ts`, `src/io/embebido.ts`, `src/io/vacio.ts`, `dist-sharepoint/` (si está versionado)
- Modify: `package.json` (quitar `build:sharepoint`, `build:publico`), `vite.config.ts` (quitar `entrada`, `unArchivo`, `sinUrlDeWasm`, `WASM_EMBEBIDO`, `comprimir`, `CARGADOR`, la rama `sp`; dejar los alias del modo web), `src/io/rhino.ts` (quitar la rama `SHAREPOINT`), `src/io/readDrawing.ts` (quitar dependencias de `embebido`), `src/io/load.ts` (quitar `partesHorneadas`, `ENTRADA`, `bajar`), `src/state/store.ts` (quitar `cargarOrigen`, `cargarPlantas`, `cargarContexto`; `cargarEntrada` solo restaura lo guardado en IndexedDB), `src/views/Fuentes.tsx` (quitar textos de SharePoint y «volver a los de origen»), `.github/workflows/pages.yml`, `README.md`, `.gitignore`
- Create: `scripts/verificar-build.mjs`
- Test: `src/engine/engine.test.ts` (quitar pruebas que leen `_entrada/` o `datos/`)

**Interfaces:**
- Produces: `npm run build` → `dist/` (sitio estático). `node scripts/verificar-build.mjs dist` sale con código 1 si
  encuentra en `dist/` un `<script type="application/octet-stream">`, un archivo `.3dm/.xlsx/.dwg/.dxf/.b64`, o un
  archivo de más de 15 MB.

- [ ] **Paso 1:** Borrar y editar lo listado. La app arranca sin datos y muestra el diálogo de Fuentes (temporal hasta la Tarea 8).
- [ ] **Paso 2:** `.gitignore`: agregar `*.3dm`, `*.xlsx`, `*.xls`, `*.dwg`, `*.dxf`, `plantas.json`, `contexto.json`, `_entrada/`, `datos/`, `campus-explorer.proyecto*.json`, `dist/`.
- [ ] **Paso 3:** Escribir `scripts/verificar-build.mjs` con las tres reglas de arriba.
- [ ] **Paso 4:** `pages.yml`: `npm ci`, `npm test`, `npm run build`, `node scripts/verificar-build.mjs dist`, subir `dist`. Comentario de cabecera: «app vacía; los datos los pone cada usuario desde su carpeta».
- [ ] **Paso 5:** README: qué es, link, «la app no trae datos», qué archivos espera la carpeta (tabla del spec §2), cómo correr `scripts/plantas/*` para producir `plantas.json`/`contexto.json`.
- [ ] **Paso 6:** Correr `npm run typecheck && npm test && npm run build && node scripts/verificar-build.mjs dist`. Esperado: todo pasa, `dist/index.html` existe.
- [ ] **Paso 7:** `npm run dev`, abrir en Chrome: la app carga sin errores en consola y sin datos.
- [ ] **Paso 8:** Commit «App vacía: sin datos horneados ni modo SharePoint».

### Task 2: Parámetros sin nada del cliente

**Files:**
- Modify: `src/engine/params.ts`, `src/engine/prepare.ts:20-42`, `src/views/colors.ts:30`, `src/views/Filtros.tsx:207`, `src/views/panels/ModeloPanel.tsx:181`, `src/views/panels/Stats.tsx:69`
- Test: `src/engine/engine.test.ts`

**Interfaces:**
- Produces: `ordenEdificios(a: string, b: string): number` en `params.ts` (orden natural, `localeCompare('es', { numeric: true })`) que reemplaza a `ORDEN_EDIFICIOS` en las vistas. `NIVELES = {}`, `EDIFICIO_ALIAS` eliminado, `DEFAULTS.tipologia = {}`, `DEFAULTS.correcciones = []`, `DEFAULTS.zonasContenedoras = []`. Se conservan `reglaPuesto`, categorías y referencias genéricas.

- [ ] **Paso 1:** Prueba `it('ordenEdificios ordena natural: 2 < 10 < A')` → `['10','A','2'].sort(ordenEdificios)` es `['2','10','A']`. Correr: falla.
- [ ] **Paso 2:** Implementar y reemplazar los usos. `edificioDe` queda: User Text «Edificio», o capa padre con `E(\d+)` → número.
- [ ] **Paso 3:** `npm test && npm run typecheck` pasan. `grep -rniE "<términos de VERIFICACION.md>" src scripts docs README.md` → sin resultados (revisar a mano los genéricos).
- [ ] **Paso 4:** Commit «Parámetros genéricos, sin reglas del cliente».

### Task 3: Reescribir el historial y publicar

Aprobado por el usuario (force push). Hacerlo con el árbol limpio de las Tareas 1–2.

- [ ] **Paso 1:** `git checkout --orphan limpio && git add -A && git commit -m "Campus Explorer: app pública vacía" ` (con la línea Claude-Session).
- [ ] **Paso 2:** `git log --all --oneline` en la rama `limpio` muestra un solo commit; `git ls-files | grep -Ei "\.(3dm|xlsx|dwg|dxf|b64)$|datos/"` vacío.
- [ ] **Paso 3:** `git branch -M limpio main && git push --force origin main`. Borrar ramas remotas viejas si existen (`git ls-remote --heads origin`).
- [ ] **Paso 4:** Esperar el workflow de Pages (`gh run watch`); abrir `https://gnslac-in-house-tools.github.io/campus-explorer/` en Chrome: carga vacía.
- [ ] **Paso 5:** Avisar al usuario: GitHub puede conservar los commits viejos accesibles por su SHA durante un tiempo; borrarlos del todo requiere pedirlo a soporte de GitHub o recrear el repo. No hacer ninguna de las dos cosas sin que lo pida.

---

## Fase 1 — Carpeta y archivo de proyecto

### Task 4: Interfaz `Carpeta`, implementación en memoria y archivo de proyecto

**Files:**
- Create: `src/io/carpeta.ts`, `src/io/carpetaMemoria.ts`, `src/engine/datos/proyecto.ts`, `src/io/proyectoArchivo.ts`
- Test: `src/engine/datos/proyecto.test.ts`, `src/io/proyectoArchivo.test.ts`

**Interfaces:**
- Produces (`src/io/carpeta.ts`):
  ```ts
  export interface ArchivoCarpeta { nombre: string; tamano: number; fecha: number }
  export interface Carpeta {
    nombre: string
    escribible: boolean
    listar(): Promise<ArchivoCarpeta[]>              // solo primer nivel, sin subcarpetas
    leer(nombre: string): Promise<ArrayBuffer>
    fecha(nombre: string): Promise<number | null>    // lastModified; null si no existe
    escribir(nombre: string, texto: string): Promise<void>  // lanza Error('La carpeta es de solo lectura') si !escribible
  }
  export interface Clasificados { modelos: string[]; excels: string[]; plantas: string | null; contexto: string | null; bases: string[]; proyecto: string | null }
  export function clasificar(nombres: string[]): Clasificados  // por extensión; ignora ~$*.xlsx (temporales de Excel)
  export const ARCHIVO_PROYECTO = 'campus-explorer.proyecto.json'
  ```
- Produces (`src/io/carpetaMemoria.ts`): `carpetaEnMemoria(archivos: Record<string, string | ArrayBuffer>, escribible = true): Carpeta & { tocar(nombre: string): void }` (`tocar` sube la fecha, simula a otra persona guardando).
- Produces (`src/engine/datos/proyecto.ts`): los tipos del proyecto, exactamente:
  ```ts
  export type Rol = 'id' | 'nombre' | 'categoria' | 'asientos' | 'vicerrectoria' | 'direccion' | 'cdDirectivo'
    | 'reservable' | 'validacion' | 'edificio' | 'nivel' | 'numEspacio' | 'tipoUso' | 'perfil'
  export interface Madre { id: string; archivo: string; hoja: string; filaEncabezados: number; llaveFila: string | null; huella: string }
  export interface Rama { id: string; madre: string; nombre: string; columnas: string[] }
  export interface FiltroColumna { valores: string[]; vacias: boolean }
  export interface Subrama { id: string; rama: string; nombre: string; filtros: Record<string, FiltroColumna>; filasOcultas: string[] }
  export interface Capa { id: string; nombre: string; clase: 'caracteristicas' | 'conteo' }
  export interface Llave { columna: string; propiedad: string; normalizacion: Record<string, string> }
  export interface Decision { id: string; campo: string; valor: string }   // id de espacio, campo, valor elegido
  export interface Aprobacion<R> { fecha: string; autor: string; huellaDatos: string; llavesFilas: string[]; resultado: R }
  export interface Liga {
    id: string; subrama: string; capa: string; tipo: 'id' | 'propiedades'
    llaves: Llave[]; llaveGranular: Llave | null; roles: Partial<Record<Rol, string>>; valorFlotante: string | null
    decisiones: Decision[]; multiEspacio: Record<string, string[]>       // llaveFila → guids
    aprobada: Aprobacion<ResultadoId> | Aprobacion<ResultadoConteo> | null
  }
  export interface Proyecto {
    version: 1; modelo: { archivo: string; huella: string } | null
    madres: Madre[]; ramas: Rama[]; subramas: Subrama[]; capas: Capa[]; ligas: Liga[]
    parametros: Params | null; revision: { n: number; fecha: string; autor: string }
  }
  export function proyectoVacio(): Proyecto   // capas: [{id:'espacios',nombre:'Espacios',clase:'caracteristicas'},{id:'empleados',nombre:'Empleados',clase:'conteo'}]
  export function leerProyecto(texto: string): Proyecto   // valida; Error('El archivo de proyecto no es válido: …')
  export function escribirProyecto(p: Proyecto): string    // JSON.stringify(p, null, 2)
  export function nuevoId(prefijo: string): string         // `${prefijo}-${crypto.randomUUID().slice(0, 8)}`
  ```
  `ResultadoId` y `ResultadoConteo` se declaran aquí vacíos (`export interface ResultadoId {}`) y se completan en las Tareas 9 y 11.
- Produces (`src/io/proyectoArchivo.ts`):
  ```ts
  export async function cargarProyecto(c: Carpeta): Promise<{ proyecto: Proyecto; fecha: number } | null>
  export type Guardado = { ok: true; fecha: number } | { ok: false; motivo: 'cambio-externo' | 'solo-lectura' }
  export async function guardarProyecto(c: Carpeta, p: Proyecto, fechaLeida: number | null): Promise<Guardado>
  export async function guardarCopia(c: Carpeta, p: Proyecto, ahora: Date): Promise<string>  // devuelve el nombre: `campus-explorer.proyecto (copia AAAA-MM-DD HHmm).json`
  ```
  `guardarProyecto` sube `revision.n` en 1 y pone `revision.fecha` (ISO).

- [ ] **Paso 1: pruebas** (`proyecto.test.ts`): `leerProyecto(escribirProyecto(proyectoVacio()))` es igual al original; `leerProyecto('{"version":2}')` lanza `/no es válido/`; `clasificar(['a.3dm','b.xlsx','~$b.xlsx','plantas.json','contexto.json','x.dxf','campus-explorer.proyecto.json','notas.txt'])` da `{ modelos:['a.3dm'], excels:['b.xlsx'], plantas:'plantas.json', contexto:'contexto.json', bases:['x.dxf'], proyecto:'campus-explorer.proyecto.json' }`.
- [ ] **Paso 2: pruebas** (`proyectoArchivo.test.ts`): (a) sin archivo → `cargarProyecto` da `null`; (b) guardar con `fechaLeida` correcta → `ok: true` y `revision.n` = 1; (c) **Review Focus 1:** cargar, `tocar(ARCHIVO_PROYECTO)`, guardar con la fecha vieja → `{ ok: false, motivo: 'cambio-externo' }` y el contenido no cambió; (d) **Review Focus 4:** `carpetaEnMemoria({}, false)` → `motivo: 'solo-lectura'`; (e) `guardarCopia` con `new Date('2026-12-07T18:05:00')` crea `campus-explorer.proyecto (copia 2026-12-07 1805).json`.
- [ ] **Paso 3:** Correr `npx vitest run src/engine/datos src/io` → fallan.
- [ ] **Paso 4:** Implementar `carpeta.ts` (solo tipos + `clasificar`), `carpetaMemoria.ts`, `proyecto.ts`, `proyectoArchivo.ts`.
- [ ] **Paso 5:** Correr de nuevo → pasan. `npm run typecheck` pasa.
- [ ] **Paso 6:** Commit «Carpeta y archivo de proyecto».

### Task 5: Implementaciones de `Carpeta` para el navegador y para desarrollo

**Files:**
- Create: `src/io/carpetaNavegador.ts`, `src/io/carpetaDev.ts`
- Modify: `vite.config.ts` (plugin `carpetaDev`), `src/state/guardado.ts` (guardar/leer el handle en IndexedDB)

**Interfaces:**
- Produces (`carpetaNavegador.ts`):
  ```ts
  export const hayAccesoCarpeta: boolean   // 'showDirectoryPicker' in window
  export async function abrirCarpeta(): Promise<Carpeta>          // showDirectoryPicker({ mode: 'readwrite' }); guarda el handle
  export async function reabrirCarpeta(): Promise<Carpeta | null> // handle guardado; requestPermission readwrite → si se niega, read → escribible:false
  export function nombreCarpetaGuardada(): Promise<string | null>
  export function carpetaDeArchivos(files: FileList): Carpeta     // <input webkitdirectory>, solo primer nivel, escribible:false
  ```
- Produces (`carpetaDev.ts`): `carpetaDev(): Carpeta` que habla con el servidor de Vite en `/_carpeta/` (GET `listar`, GET archivo, PUT archivo). Solo se importa si `import.meta.env.DEV`. El plugin de Vite sirve el directorio de la variable de entorno `CAMPUS_CARPETA` (si no está definida, el plugin no hace nada); rechaza rutas con `..` o `/`.
- La app usa `carpetaDev()` cuando la URL trae `?carpeta=dev` en desarrollo. Así se verifica en Chrome sin el diálogo nativo (que la automatización no puede manejar).

- [ ] **Paso 1:** Implementar. `guardado.ts`: nuevo store de IndexedDB `carpeta` (versión de la base 2) con la clave `'actual'`.
- [ ] **Paso 2:** `npm run typecheck` pasa.
- [ ] **Paso 3:** `CAMPUS_CARPETA=C:/dev/campus-datos-prueba npm run dev`; en Chrome, consola: `await (await import('/src/io/carpetaDev.ts')).carpetaDev().listar()` → lista los archivos de la Tarea 0.
- [ ] **Paso 4:** Commit «Carpeta: File System Access, solo lectura y modo de desarrollo».

---

## Fase 2 — Tablas, recetas e historial

### Task 6: Tablas y recetas (motor puro)

**Files:**
- Create: `src/engine/datos/tabla.ts`, `src/engine/datos/recetas.ts`
- Test: `src/engine/datos/recetas.test.ts`

**Interfaces:**
- Produces (`tabla.ts`):
  ```ts
  export interface Tabla { columnas: string[]; filas: string[][] }    // filas alineadas con columnas, todo texto recortado
  export function hojasDe(bytes: ArrayBuffer): string[]
  export function leerTabla(bytes: ArrayBuffer, hoja: string, filaEncabezados: number): Tabla  // 1 = primera fila; filas vacías fuera; encabezados vacíos → 'Columna N'; repetidos → 'X (2)'
  export function huella(t: Tabla): string   // FNV-1a 32 bits en hex de columnas + filas
  ```
- Produces (`recetas.ts`):
  ```ts
  export interface Vista { tabla: Tabla; llaves: string[]; faltantes: string[] }   // llaves: valor de llaveFila por fila (o índice 1-based como texto)
  export function vistaMadre(t: Tabla, llaveFila: string | null): Vista
  export function aplicarRama(v: Vista, r: Rama): Vista              // columnas en el orden de la rama; las que no existen → faltantes
  export function aplicarSubrama(v: Vista, s: Subrama): Vista        // filtros (valores ∪ vacías) en AND entre columnas; quita filasOcultas
  export function vistaDe(p: Proyecto, tablas: Record<string, Tabla>, nodo: { madre?: string; rama?: string; subrama?: string }): Vista
  export function valoresDistintos(v: Vista, columna: string): { valor: string; n: number }[]   // orden: n desc, luego valor; '' aparece como valor ''
  export function vaciasPorColumna(v: Vista): Record<string, number>
  export function diffLlaves(antes: string[], ahora: string[]): { nuevas: string[]; idas: string[] }
  ```
  Un filtro sin `valores` y con `vacias: false` en una columna = esa columna no filtra (equivale a «Seleccionar todo»).

- [ ] **Paso 1: pruebas** con una tabla sintética creada con SheetJS (`XLSX.utils.aoa_to_sheet`) de 6 filas y columnas `ID, Edificio, Nivel, Num, Perfil, Tipo de uso`, con una fila con `Nivel` vacío, un número `5100.10` con formato `0.00`, y un texto `' Edificio 6 '`:
  - `leerTabla` devuelve `'5100.10'` (texto mostrado) y `'Edificio 6'` (recortado); `hojasDe` lista las hojas.
  - `huella` cambia si cambia una celda y no si no cambia.
  - `aplicarRama` con `columnas: ['Edificio','Nivel','Inexistente']` → columnas `['Edificio','Nivel']`, `faltantes: ['Inexistente']` (**Review Focus 2**).
  - `aplicarSubrama` con `filtros: { Perfil: { valores: ['Profesor'], vacias: false } }` y `filasOcultas: ['P3']` → solo los profesores menos `P3`; `{ Nivel: { valores: [], vacias: true } }` → solo la fila de nivel vacío.
  - `valoresDistintos` de `Perfil` → `[{valor:'Administrativo',n:3},{valor:'Profesor',n:3}]` (empate: orden alfabético).
  - `diffLlaves(['a','b'],['b','c'])` → `{ nuevas:['c'], idas:['a'] }`.
- [ ] **Paso 2:** Correr → fallan. **Paso 3:** Implementar. **Paso 4:** Correr → pasan.
- [ ] **Paso 5:** Commit «Tablas y recetas: madre, columnas y filas».

### Task 7: Historial (deshacer / rehacer) y store del proyecto

**Files:**
- Create: `src/engine/datos/historial.ts`, `src/state/proyecto.ts`
- Test: `src/engine/datos/historial.test.ts`

**Interfaces:**
- Produces (`historial.ts`):
  ```ts
  export interface Historial<T> { pasado: { estado: T; etiqueta: string }[]; presente: T; futuro: { estado: T; etiqueta: string }[] }
  export function historial<T>(inicial: T): Historial<T>
  export function hacer<T>(h: Historial<T>, siguiente: T, etiqueta: string, limite = 200): Historial<T>  // vacía futuro
  export function deshacer<T>(h: Historial<T>): Historial<T>   // sin pasado → mismo h
  export function rehacer<T>(h: Historial<T>): Historial<T>
  ```
- Produces (`src/state/proyecto.ts`, zustand):
  ```ts
  interface EstadoProyecto {
    carpeta: Carpeta | null; fechaProyecto: number | null
    h: Historial<Proyecto>; tablas: Record<string, Tabla>     // por madre.id
    guardado: 'ok' | 'guardando' | 'cambio-externo' | 'solo-lectura' | 'error'
    abrir(c: Carpeta): Promise<void>                            // lee proyecto (o vacío) y las tablas de sus madres
    cambiar(fn: (p: Proyecto) => Proyecto, etiqueta: string): void   // hacer() + guardar con retardo de 600 ms
    deshacer(): void; rehacer(): void
    recargarExterno(): Promise<void>; guardarComoCopia(): Promise<void>
  }
  export const useProyecto: UseBoundStore<StoreApi<EstadoProyecto>>
  ```
  Atajos: un `keydown` global en `App.tsx`: Ctrl+Z → `deshacer`, Ctrl+Y y Ctrl+Shift+Z → `rehacer`, salvo si el foco está en `input`, `textarea` o `[contenteditable]`, o si hay un asistente abierto (el asistente maneja su propio Ctrl+Z, Tarea 10).

- [ ] **Paso 1: pruebas** de `historial`: hacer A→B→C, deshacer dos veces da A, rehacer da B, hacer D desde B vacía el futuro; `limite: 2` conserva solo los 2 pasados más recientes.
- [ ] **Paso 2:** Correr → fallan. **Paso 3:** Implementar ambos archivos. **Paso 4:** Correr → pasan; `npm run typecheck` pasa.
- [ ] **Paso 5:** Commit «Historial y store del proyecto».

### Task 8: Bienvenida, elección de archivos y ventana de datos

**Files:**
- Create: `src/views/Bienvenida.tsx`, `src/views/datos/VentanaDatos.tsx`, `src/views/datos/Arbol.tsx`, `src/views/datos/TablaDatos.tsx`, `src/views/datos/MenuFiltro.tsx`, `src/views/datos/SelectorColumnas.tsx`, `src/views/datos/NuevaMadre.tsx`, `src/io/exportarUserText.ts`
- Modify: `src/App.tsx`, `src/state/store.ts` (armar `Dataset` desde la carpeta), `src/views/Fuentes.tsx` (pasa a «Carpeta»: nombre, archivos usados, estado de guardado, «Cambiar carpeta»), `src/io/load.ts`
- Test: `src/io/exportarUserText.test.ts`

**Interfaces:**
- Consumes: `Carpeta`, `clasificar`, `useProyecto`, `leerTabla`, `hojasDe`, `vistaDe`, `valoresDistintos`, `vaciasPorColumna`.
- Produces: `exportarUserText(spaces: RawSpace[]): ArrayBuffer` — xlsx con hoja `Espacios`, columnas `ID` + todas las demás llaves de User Text en orden alfabético, una fila por objeto. Se escribe en la carpeta como `espacios-desde-3dm.xlsx` si es escribible; si no, se descarga.
- Produces: `store.cargarDesdeCarpeta(c: Carpeta, elegidos: { modelo: string; bases: string[] }): Promise<void>` — lee `.3dm`, `plantas.json`, `contexto.json` y bases con los lectores actuales y arma `data` con `dataset()`.

Comportamiento (spec §2 y §4):
- Sin carpeta: `Bienvenida` con «Abrir carpeta» (o «Elegir carpeta (solo lectura)» si `!hayAccesoCarpeta`) y «Reabrir <nombre>» si hay una guardada. Texto: los archivos no salen de esta computadora.
- Con varios `.3dm`: preguntar cuál; se guarda en `proyecto.modelo`.
- Si el proyecto no tiene madre y hay Excel: `NuevaMadre` (archivo → hoja → fila de encabezados con vista de las 5 primeras filas → columna llave de fila, opcional).
- `VentanaDatos` (pantalla completa sobre el visor, se abre con un botón «Datos» en la barra superior): `Arbol` a la izquierda (madre → ramas → sub-ramas → liga, con iconos de estado de liga: sin liga / pendiente / aprobada / desactualizada), contenido a la derecha:
  - Madre: `TablaDatos` de solo lectura.
  - Rama: `SelectorColumnas` (casillas, buscar, arrastrar para reordenar) + tabla resultante.
  - Sub-rama: tabla con `MenuFiltro` por encabezado (valores con conteo, buscar, «(vacías)», «Seleccionar todo»; las columnas se eligen en la rama, no aquí) y selección de filas con «Ocultar filas»; contador «N de M filas»; fila de vacías por columna bajo los encabezados.
  - Botones del árbol: «+ Rama» en la madre, «+ Sub-rama» en una rama, «Ligar…» en una sub-rama (abre el asistente, Fase 3/4), renombrar y borrar con confirmación.
  - Avisos de `faltantes` (columnas que ya no existen) en la rama y sus sub-ramas.
- `TablaDatos`: virtualizada a mano (altura de fila fija de 28 px, solo las filas visibles + 10 de margen), encabezado fijo, ancho de columna por contenido hasta 320 px.
- Todo cambio pasa por `useProyecto.cambiar(fn, etiqueta)`.
- Parámetros de la calculadora: `store.setParams`/`resetParams` escriben en `proyecto.parametros` vía `cambiar` (con deshacer); al abrir, `params = proyecto.parametros ?? cloneParams(DEFAULTS)`. Se deja de usar `localStorage['campus.params.v2']`.
- Barra superior: indicador de guardado y, si `cambio-externo`, aviso con «Recargar su versión» / «Guardar la mía como copia».

- [ ] **Paso 1: prueba** de `exportarUserText`: dos `RawSpace` con attrs `{ID:'1-101', Nombre:'Oficina'}` y `{ID:'1-102', Categoría:'Soporte'}` → la hoja `Espacios` tiene encabezados `['ID','Categoría','Nombre']` y 2 filas. Correr → falla; implementar; pasa.
- [ ] **Paso 2:** Implementar las vistas y la conexión del store.
- [ ] **Paso 3:** `npm run typecheck && npm test` pasan.
- [ ] **Paso 4 (Chrome):** `CAMPUS_CARPETA=C:/dev/campus-datos-prueba npm run dev`, abrir `http://localhost:5173/?carpeta=dev`: elegir el Excel de personas → su hoja → la columna llave de fila (el identificador de la persona); crear rama «Personal» con las columnas de persona; sub-rama «Profesores» filtrando la columna de perfil a los valores de profesor (y otra columna, si hace falta, como dice `VERIFICACION.md`) → el contador da la cifra esperada de `VERIFICACION.md`. Ocultar una fila, Ctrl+Z la regresa, Ctrl+Y la vuelve a ocultar. Recargar la página: todo sigue (vino del archivo de proyecto en la carpeta).
- [ ] **Paso 4b:** Cambiar un parámetro en la Calculadora, recargar: el valor sigue (está en el archivo de proyecto); Ctrl+Z lo regresa.
- [ ] **Paso 5:** Editar a mano `campus-explorer.proyecto.json` en la carpeta (cambiar un nombre) mientras la app está abierta; hacer un cambio en la app → aparece el aviso de cambio externo.
- [ ] **Paso 6:** Commit «Bienvenida, carpeta y ventana de datos».

---

## Fase 3 — Liga por ID (capa «Espacios»)

### Task 9: Normalización y liga por ID (motor puro)

**Files:**
- Create: `src/engine/datos/normalizar.ts`, `src/engine/datos/ligaId.ts`
- Modify: `src/engine/datos/proyecto.ts` (completar `ResultadoId`)
- Test: `src/engine/datos/normalizar.test.ts`, `src/engine/datos/ligaId.test.ts`

**Interfaces:**
- Produces (`normalizar.ts`):
  ```ts
  export function proponerNormalizacion(valoresDataset: string[], valores3dm: string[]): Record<string, string>
  export function normalizar(valor: string, n: Record<string, string>): string   // n[valor.trim()] ?? valor.trim()
  ```
  Reglas, en orden, solo si el destino existe en `valores3dm`: igual; igual sin mayúsculas ni acentos; sin prefijo
  `Edificio `/`Edif. `; dígitos `d` → `N{d}`; una letra `X` → `N{X}`; `Sótano`/`Sotano` → `NSO`. Sin pareja → no entra.
- Produces (`ligaId.ts`):
  ```ts
  export const CAMPO_DE_ROL: Record<Rol, string>  // nombre→'Nombre', categoria→'Categoría', asientos→'Número de asientos', vicerrectoria→'Vicerrectoría', direccion→'Dirección', cdDirectivo→'CD Directivo', reservable→'Reservable', validacion→'Validación', edificio→'Edificio', nivel→'Nivel', id→'ID', numEspacio→'Num. espacio', tipoUso→'Tipo de uso', perfil→'Perfil'
  export interface EspacioLiga { guid: string; id: string; anterior: Record<string, string> }  // anterior = User Text (sin 'ID')
  export interface OpcionConflicto { valor: string; n: number; origen: 'tabla' | 'anterior' }
  export interface Conflicto { id: string; campo: string; opciones: OpcionConflicto[] }
  export interface ResultadoId {
    asignados: Record<string, Record<string, string>>   // guid → campo → valor (campos ya renombrados por rol)
    sinFila: string[]                                    // guids sin fila
    sinGeometria: { llave: string; id: string }[]        // filas cuyo ID no está en el modelo
    duplicadosModelo: string[]                            // IDs con 2+ geometrías
    conflictos: Conflicto[]                               // sin decisión todavía
  }
  export function ligarPorId(v: Vista, liga: Liga, espacios: EspacioLiga[]): ResultadoId
  export type Criterio = 'masFrecuente' | 'anterior' | 'nuevo'
  export function resolverTodos(c: Conflicto[], criterio: Criterio): Decision[]
  ```
  Algoritmo de `ligarPorId`: agrupar filas por `normalizar(fila[roles.id], llaves[0].normalizacion)` (filas con ID vacío → no entran y no son faltantes de geometría); por cada campo (todas las columnas de la vista salvo la del ID, renombradas con `CAMPO_DE_ROL` si tienen rol): valores distintos no vacíos del grupo; si hay uno y coincide con `anterior[campo]` (o no hay anterior) → asignado; si hay más de uno, o uno distinto del anterior no vacío → conflicto (opciones de tabla con su conteo + la anterior con `n: 0`, `origen: 'anterior'`). Si existe una `Decision` para `(id, campo)` → se usa su valor y no hay conflicto. Un ID con 2+ geometrías asigna a todas y va a `duplicadosModelo`.

- [ ] **Paso 1: pruebas de `normalizar`** (**Review Focus 3**): `proponerNormalizacion(['Edificio 6','3','Sótano','A','Pabellon','X'], ['6','N3','NSO','NA','Pabellón'])` → `{ 'Edificio 6':'6', '3':'N3', 'Sótano':'NSO', 'A':'NA', 'Pabellon':'Pabellón' }` (sin `X`); `normalizar(' 3 ', {'3':'N3'})` → `'N3'`.
- [ ] **Paso 2: pruebas de `ligarPorId`** con una vista sintética (`ID, Nombre, Dirección`) y 4 espacios:
  - ID con 3 filas iguales → `asignados[guid].Nombre === 'Oficina'`, sin conflicto.
  - ID con filas `Dirección` = `A, A, B` → un `Conflicto` con opciones `[{valor:'A',n:2,origen:'tabla'},{valor:'B',n:1,origen:'tabla'}]`; con `Decision {id, campo:'Dirección', valor:'A'}` → asignado `'A'` y sin conflicto.
  - `anterior.Nombre = 'Sala'` y tabla dice `'Oficina'` → conflicto con opción `origen:'anterior'`.
  - Fila con ID inexistente → `sinGeometria`; espacio sin fila → `sinFila`.
  - **Review Focus 5:** dos espacios con ID `1-101` → ambos en `asignados` y `duplicadosModelo: ['1-101']`.
  - `resolverTodos(conflictos, 'masFrecuente')` elige `'A'`; `'anterior'` elige la opción `origen:'anterior'` cuando existe y si no la más frecuente.
- [ ] **Paso 3:** Correr → fallan. **Paso 4:** Implementar. **Paso 5:** Correr → pasan.
- [ ] **Paso 6:** Commit «Liga por ID: normalización, conflictos y resultado».

### Task 10: Asistente de liga por ID y capa «Espacios» en el tablero

**Files:**
- Create: `src/engine/datos/capas.ts`, `src/views/liga/Asistente.tsx`, `src/views/liga/PasoLlaves.tsx`, `src/views/liga/PasoVistaPrevia.tsx`, `src/views/liga/PasoConflictos.tsx`, `src/views/liga/TablaNormalizacion.tsx`
- Modify: `src/state/store.ts` (aplicar la capa al armar `data`), `src/views/FichaEspacio.tsx` (sección «Características», con «antes en el .3dm: …» cuando difiere), `src/views/scene/Viewport3D.tsx` y `src/views/plan/Plan2D.tsx` (resaltado de vista previa)
- Test: `src/engine/datos/capas.test.ts`

**Interfaces:**
- Consumes: `ligarPorId`, `resolverTodos`, `proponerNormalizacion`, `vistaDe`, `useProyecto`.
- Produces (`capas.ts`):
  ```ts
  export function aplicarCapaEspacios(spaces: RawSpace[], r: ResultadoId | null): RawSpace[]
  // attrs = { ...attrs del .3dm, ...r.asignados[guid] }; guarda los originales en attrs['__anterior'] como JSON solo si difieren. Sin r → spaces igual.
  export function estadoLiga(l: Liga, vistaActual: Vista, huellaModelo: string): 'sin' | 'pendiente' | 'aprobada' | 'desactualizada'
  // desactualizada: aprobada.huellaDatos ≠ huella(vista) + huellaModelo
  ```
- El asistente se abre desde «Ligar…» en una sub-rama. Pasos con «Siguiente / Aprobar» y «Cancelar» (spec §5): 1) tipo (ID | propiedades), capa destino (solo las de clase compatible), roles (selector por columna), llave con `TablaNormalizacion` propuesta y editable; 2) vista previa con conteos, lista filtrable de faltantes y resaltado en 3D/planta (verde = ligado, rojo = sin fila, gris = fuera); 3) conflictos agrupados por campo con «elegir», y botones «el más frecuente / conservar anterior / usar nuevo para todos los iguales»; 4) aprobar → `cambiar(p => …liga.aprobada = { fecha, autor, huellaDatos, llavesFilas, resultado }, 'Aprobar liga …')`. Dentro del asistente, Ctrl+Z regresa un paso. Cancelar no toca el proyecto.
- Liga desactualizada: el tablero sigue con el `resultado` guardado; aviso en el árbol y en la barra («el Excel cambió: N filas nuevas, M que ya no están») usando `diffLlaves(aprobada.llavesFilas, vista.llaves)`; «Revisar» reabre el asistente con las decisiones previas.
- Autor: nombre pedido la primera vez que se aprueba algo, guardado en `localStorage['campus.autor']`.

- [ ] **Paso 1: pruebas** de `aplicarCapaEspacios` (attr reemplazado y `__anterior` con el valor viejo; sin resultado no cambia nada) y de `estadoLiga` (los cuatro estados). Correr → fallan; implementar; pasan.
- [ ] **Paso 2:** Implementar el asistente y la conexión.
- [ ] **Paso 3:** `npm run typecheck && npm test` pasan.
- [ ] **Paso 4 (Chrome, `?carpeta=dev`):** sin columna de ID de espacio en el Excel de personas todavía, usar el Excel que genera «Exportar User Text» (`espacios-desde-3dm.xlsx`) como segunda madre: rama con todas las columnas, sub-rama «Todos», ligar por ID a «Espacios» → vista previa: 0 sin fila, 0 conflictos; cambiar a mano un `Nombre` en una copia del Excel → aparece 1 conflicto con la opción «anterior». Aprobar; la ficha muestra «Características» con «antes en el .3dm». Ctrl+Z quita la aprobación.
- [ ] **Paso 5:** Commit «Asistente de liga por ID y capa Espacios».

---

## Fase 4 — Liga por propiedades (capa «Empleados»)

### Task 11: Liga de conteo (motor puro)

**Files:**
- Create: `src/engine/datos/ligaConteo.ts`
- Modify: `src/engine/datos/proyecto.ts` (completar `ResultadoConteo`)
- Test: `src/engine/datos/ligaConteo.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface EspacioConteo { guid: string; id: string; props: Record<string, string> }   // attrs efectivos (con Edificio y Nivel resueltos)
  export interface FuenteConteo { subrama: string; nombre: string; vista: Vista; liga: Liga }
  export interface NivelConteo { clave: string; valores: Record<string, string>; total: number; porSubrama: Record<string, number>; flotantes: number; conGranular: number; resumen: Record<string, Record<string, number>> }
  export type MotivoFalta = 'sinValor' | 'nivelSinGeometria' | 'sinNormalizar'
  export interface ResultadoConteo {
    niveles: Record<string, NivelConteo>      // clave = valores 3dm de las llaves unidos con '|', p. ej. '6|N3'
    granular: Record<string, { total: number; porSubrama: Record<string, number> }>   // por guid
    filas: Record<string, { nivel: string | null; espacios: string[]; subramas: string[] }>   // por llave de fila
    faltantes: { llave: string; subrama: string; motivo: MotivoFalta }[]
    traslapes: { a: string; b: string; n: number }[]
  }
  export function ligarPorPropiedades(fuentes: FuenteConteo[], espacios: EspacioConteo[]): ResultadoConteo
  ```
  Reglas: cada fila se identifica por su llave de fila y cuenta **una vez** en el total aunque esté en varias sub-ramas
  (`porSubrama` sí la cuenta en cada una; `traslapes` lista los pares con filas compartidas). Faltante si alguna llave
  está vacía (`sinValor`), si el valor no está en la normalización ni existe tal cual entre los valores del modelo
  (`sinNormalizar`), o si la combinación no existe en ningún espacio (`nivelSinGeometria`). Flotante =
  `fila[roles.tipoUso] === valorFlotante`: suma al nivel y nunca a `granular`. No flotante con `llaveGranular` que
  coincide con un `id` de espacio de ese mismo nivel → `granular` y `conGranular`. `liga.multiEspacio[llave]` (si existe)
  reemplaza los espacios granulares de esa fila. `resumen`: por cada columna de la vista (salvo la llave de fila), conteo
  de valores no vacíos.

- [ ] **Paso 1: pruebas** con 3 niveles sintéticos (`6|N1` con espacios `6-101` y `6-102`, `6|N2`, `9|N1`) y dos sub-ramas «Prof» y «Adm» que comparten una fila:
  - Total de `6|N1` cuenta la fila compartida una vez; `porSubrama` la cuenta en las dos; `traslapes = [{a:'Prof',b:'Adm',n:1}]`.
  - Fila `Edificio 6 / 1` con normalización `{ 'Edificio 6':'6', '1':'N1' }` cae en `6|N1`.
  - Flotante con `Num = 6-101` suma a `flotantes` del nivel y **no** a `granular['g-6-101']`.
  - Asignado con `Num = 6-101` → `granular['g-6-101'].total === 1`, `conGranular === 1`.
  - Fila `9 / N2` (ambos valores existen en el modelo, la combinación no) → faltante `nivelSinGeometria`; fila sin nivel → `sinValor`; fila `Edificio 99` sin normalizar → `sinNormalizar`.
  - `multiEspacio: { P5: ['g-6-101','g-6-102'] }` → P5 aparece en el granular de los dos.
  - `resumen['Dirección']` del nivel cuenta los valores.
- [ ] **Paso 2:** Correr → fallan. **Paso 3:** Implementar. **Paso 4:** Correr → pasan.
- [ ] **Paso 5:** Commit «Liga por propiedades: conteo por nivel, flotantes y granular».

### Task 12: Personas desde la capa «Empleados» (motor existente)

**Files:**
- Delete: `src/io/readPeople.ts`
- Modify: `src/engine/types.ts` (`RawPerson`, `Person`, `Space`, `Dataset`), `src/engine/prepare.ts:200-226`, `src/engine/metrics.ts` (`agregados`, `porEquipo`, `edificioNivel`, KPI «personas»), `src/engine/jerarquia.ts:40-75`, `src/engine/params.ts` (quitar `alcanceIncluido`, `ligarPorId`), `src/views/panels/Calculadora.tsx:300-320`, `src/state/derived.ts`, `src/views/Filtros.tsx:199,266`, `src/io/load.ts`
- Create: `src/engine/datos/personas.ts`
- Test: `src/engine/engine.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export interface RawPerson { llave: string; grupo: string; edificio: string; nivel: string; nivelClave: string; flotante: boolean; tipoUso: string; vicerrectoria: string; direccion: string; espacios: string[] }
  export interface Person extends RawPerson { sp: Space | null }   // sp = primer espacio granular
  // Space: se quitan nAM; nCuarto = personas granulares; gente = personas granulares
  ```
  `grupo` = nombre de la sub-rama (si la fila está en varias, la primera según el orden del proyecto).
- Produces (`personas.ts`): `personasDeConteo(r: ResultadoConteo, fuentes: FuenteConteo[]): RawPerson[]` (solo filas con `nivel` no nulo; `vicerrectoria`/`direccion` de sus roles si están marcados, si no `''`).
- Cambio de regla en métricas: una persona cuenta en una vista si **su nivel** (`nivelClave`) tiene al menos un espacio visible (antes: si su espacio era visible). `sobrecupos` usa `nCuarto` (granular). Fórmula del KPI «Personas»: «Personas de la capa Empleados cuyo edificio y nivel tienen espacios visibles (total del nivel, incluye flotantes)».
- Filtro «grupo»: un espacio pasa si su nivel tiene personas de ese grupo.

- [ ] **Paso 1:** Actualizar las pruebas existentes de `prepare`/`agregados` a la regla por nivel: un nivel con 2 espacios visibles y 5 personas (2 granulares, 3 flotantes) → `agregados(...).personas.length === 5`; ocultar un espacio del nivel (filtro) → siguen 5; ocultar los dos → 0. `personasDeConteo` de un resultado sintético da `grupo` y `flotante` correctos.
- [ ] **Paso 2:** Correr → fallan. **Paso 3:** Implementar. **Paso 4:** `npm test && npm run typecheck` pasan.
- [ ] **Paso 5:** Commit «Personas desde la capa Empleados, contadas por nivel».

### Task 13: Asistente de conteo, banda del nivel y ficha de personas

**Files:**
- Create: `src/views/nivel/BandaNivel.tsx`, `src/views/nivel/EtiquetaNivel3D.tsx`, `src/views/liga/PasoMultiEspacio.tsx`, `src/views/panels/EmpleadosPanel.tsx`
- Modify: `src/views/liga/Asistente.tsx` y `PasoLlaves.tsx`/`PasoVistaPrevia.tsx` (modo propiedades), `src/views/plan/Plan2D.tsx` (banda + chip «+N sin ubicar»), `src/views/scene/Viewport3D.tsx` (etiqueta sobre cada losa), `src/views/FichaEspacio.tsx` (sección «Personas»: granular por sub-rama + línea «Nivel: total N · P por puesto»), `src/App.tsx` (pestaña «Empleados»), `src/state/store.ts`

**Interfaces:**
- Consumes: `ligarPorPropiedades`, `personasDeConteo`, `proponerNormalizacion`, `estadoLiga`.
- Liga de conteo desactualizada: mismo comportamiento que en la Tarea 10 (`estadoLiga`, aviso con `diffLlaves`, «Revisar»).
- Varias sub-ramas → una capa: al aprobar la liga de una sub-rama de conteo, el resultado de la capa se recalcula con **todas** las ligas aprobadas que apuntan a ella (`ligarPorPropiedades` con todas sus fuentes); cada liga guarda su propia aprobación.
- `BandaNivel` (planta 2D, nivel en foco): «<Edificio> · <Nivel> — TOTAL DEL NIVEL N personas», barra con la parte granular, «en espacio identificado G · sin espacio en el 3DM N−G», «puestos del nivel P → N/P personas por puesto», desglose por sub-rama. Espacios con granular pintados con su conteo; sin dato en gris; chip «+N−G sin ubicar».
- `EtiquetaNivel3D`: total del nivel sobre la losa (Html de drei), visible con el color por «personas».
- `EmpleadosPanel`: tabla Edificio × Nivel con total, desglose por sub-rama, puestos, personas por puesto; totales por edificio y campus; lista de faltantes con motivo.
- Asistente en modo propiedades: llaves Edificio + Nivel (propiedades del modelo elegibles de una lista), granular opcional, rol `tipoUso` + valor flotante; vista previa con conteos por motivo y resaltado de niveles con/sin datos; paso opcional `PasoMultiEspacio` (buscar una fila, elegir espacios del nivel).

- [ ] **Paso 1:** Implementar.
- [ ] **Paso 2:** `npm run typecheck && npm test && npm run build && node scripts/verificar-build.mjs dist` pasan.
- [ ] **Paso 3 (Chrome, `?carpeta=dev`):** con la rama «Personal» y sus tres sub-ramas de perfil (con los filtros y cifras de `VERIFICACION.md`), ligar cada una a «Empleados» por Edificio + Nivel aceptando la normalización propuesta. Vista previa de las tres juntas: los conteos por motivo deben cuadrar con `VERIFICACION.md` (y sumar el total). Un nivel con muchas personas muestra su banda con total, granular y «sin ubicar». Ctrl+Z deshace la última aprobación.
- [ ] **Paso 4:** Commit «Capa Empleados: asistente, banda del nivel y panel».

### Task 14: Cierre

- [ ] **Paso 1:** README: flujo completo (abrir carpeta → madre → ramas → sub-ramas → ligas), formato del archivo de proyecto, navegadores.
- [ ] **Paso 2:** `npm run typecheck && npm test && npm run build && node scripts/verificar-build.mjs dist`.
- [ ] **Paso 3:** Commit y `git push origin main` (push normal); esperar Pages y abrir el link en Chrome: bienvenida sin datos.
- [ ] **Paso 4:** `grep -rniE` con los términos de `VERIFICACION.md` sobre `dist/` y el repo → sin resultados.
- [ ] **Paso 5:** Actualizar la memoria `repo-publico-campus-explorer.md`: el repo público ya es el único código vivo, vacío, con historial nuevo; el privado está congelado para el HTML de SharePoint.
