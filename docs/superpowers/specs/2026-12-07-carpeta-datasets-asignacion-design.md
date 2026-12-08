# Campus Explorer vacío: carpeta de proyecto, dataset madre en cuatro niveles y liga a la geometría

Fecha: 2026-12-07 · Estado: borrador para aprobación

## Intención

Hoy el Campus Explorer viaja con los datos dentro (horneados en el HTML) y las características de cada espacio vienen
escritas como User Text en el modelo de Rhino. Se quiere lo contrario:

- Una **app pública y vacía**, en un link de GitHub Pages, sin nada del cliente. Cada equipo le da **una carpeta** (de red
  o sincronizada desde SharePoint/OneDrive) y la app lee de ahí, sin subir nada a ningún servidor.
- El `.3dm` solo aporta **geometría + ID** por espacio. Todo lo demás llega de una **base de datos en Excel** que la app
  carga, recorta, filtra y liga a la geometría.
- **Una sola base** (el dataset madre, intocable) de la que salen, por recetas, los subconjuntos que se necesiten.
  Ejemplo: de la hoja de personas salen una rama «Listado de espacios» (columnas de espacio) y una rama «Personal»
  (columnas de persona), y de «Personal» salen los perfiles.
- Lo que se liga a la geometría forma **capas que nunca se mezclan**: las características del espacio (liga por ID) y las
  personas (liga por varias propiedades, sumadas por edificio y nivel). Cada capa tiene sus métricas, vistas y diagramas.

Preguntas que tiene que contestar el tablero: qué espacios hay y con qué características, y **cuántas personas hay por
edificio y por nivel, por perfil**. También sirve para **encontrar datos faltantes** de la base.

### Por qué las personas van por nivel y no por espacio

La base de personas y la volumetría no coinciden espacio por espacio: hay números de espacio que no existen en el 3DM y
viceversa, y en las zonas de planta abierta la base trae el número de escritorio, no el del cuarto. Una persona
**flotante** trae edificio y nivel pero puede sentarse en cualquier espacio de ese nivel (o en sus áreas comunes). Por eso
la unidad de análisis de personas es **edificio + nivel**: ahí todos suman. El dato por espacio es un extra («granular»)
que se incrusta cuando la llave lo permite y siempre se distingue del total del nivel.

En las pruebas, ligar por número de espacio dejaba fuera a la mayoría de las personas y ligar por edificio + nivel ubicaba
a casi todas; el resto no trae edificio/nivel o su nivel no está modelado. (Las cifras no se registran aquí.)

## El modelo de cuatro niveles

```
1  MADRE  (archivo + hoja; intocable)
├─ 2  RAMA «Listado de espacios»      eje Y: qué columnas
│   └─ 3  SUB-RAMA «Todos»             eje X: qué filas
│       └─ 4  LIGA por ID              una fila ↔ una geometría
└─ 2  RAMA «Personal»                 eje Y: columnas de persona
    ├─ 3  SUB-RAMA «Profesores»        eje X: filtro de perfil
    │   └─ 4  LIGA por Edificio + Nivel
    ├─ 3  SUB-RAMA «Perfil B»
    │   └─ 4  LIGA por Edificio + Nivel
    └─ 3  SUB-RAMA «Perfil C»
        └─ 4  LIGA por Edificio + Nivel
```

| Nivel | Qué hace | Qué guarda la receta |
|---|---|---|
| 1 Madre | Una hoja de un Excel, tal cual. Nunca cambia. | archivo, hoja, fila de encabezados, columna llave de fila, huella |
| 2 Rama | **Eje Y**: elige columnas (y su orden). Sin filtros de filas. | columnas incluidas |
| 3 Sub-rama | **Eje X**: elige filas: filtros por columna como en Excel y filas ocultas a mano. | filtros, filas ocultas |
| 4 Liga | Cómo la sub-rama se pega a la geometría y en qué capa. | tipo de liga, llaves, normalización, capa, conflictos resueltos, resultado aprobado |

- Cantidad ilimitada en cada nivel; solo esos cuatro niveles.
- Cada sub-rama puede tener su liga (o ninguna, si solo se usa para revisar datos).
- Cada liga dice **a qué capa** escribe. Hay dos clases de capa:
  - **Capa de características** (liga por ID): da a cada geometría un valor por columna. Hoy hay una: «Espacios».
  - **Capa de conteo** (liga por varias propiedades): suma filas por grupo de geometrías (p. ej. edificio + nivel). Hoy
    hay una: «Empleados», alimentada por las tres sub-ramas de perfil.
- Las capas no se mezclan: una liga a «Empleados» nunca escribe características, y la capa «Espacios» nunca cuenta
  personas.

### Liga por ID (capa de características)

- Llave: una columna de la sub-rama ↔ el ID de la geometría (User Text «ID» del `.3dm`), con normalización opcional.
  La base va a traer una columna con el ID de espacio (el equipo del cliente la está agregando).
- Varias filas con el mismo ID (pasa porque la madre es una fila por persona): por columna, si todas las filas dicen lo
  mismo, ese es el valor; **si difieren, es conflicto**: la app muestra el espacio, los valores y cuántas filas traen
  cada uno, y el usuario elige uno, o «el más frecuente» para todos los casos iguales. (Opción B, elegida por el usuario.)
- También es conflicto si la geometría ya tenía ese valor (User Text anterior del `.3dm` o una liga previa a la misma
  capa) y difiere: «conservar anterior / usar nuevo».

### Liga por varias propiedades (capa de conteo)

- Llaves: varias columnas ↔ propiedades de la geometría (p. ej. Edificio + Nivel), con tabla de normalización que la app
  propone (`Edificio 6` → `6`, `3` → `N3`, `Sótano` → `NSO`…) y el usuario corrige.
- Cada fila suma al grupo de geometrías que comparte esos valores (el nivel). Una fila marcada como flotante solo suma
  al nivel.
- Llave granular opcional (p. ej. número/ID de espacio): si además coincide con una geometría, la fila también se
  incrusta en ese espacio como dato granular, marcado así.
- Una fila puede quedar en varios espacios si el usuario lo indica en la aprobación (la base actual no trae casos).
- Varias sub-ramas pueden alimentar la misma capa de conteo: el total cuenta cada fila una vez (por llave de fila) y el
  desglose muestra cada sub-rama, con aviso si se traslapan.

## Metas

1. App pública vacía en el link actual de Pages, sin datos del cliente en el código, el build **ni el historial**.
2. Abrir una carpeta (Chrome/Edge) y leer: el `.3dm` (geometría + ID; si trae más User Text, se lee como dato anterior),
   los Excel, y los auxiliares de plantas y contexto si están.
3. Crear una madre eligiendo archivo + hoja; verla en una tabla tipo Excel de solo lectura.
4. Crear ramas (columnas), sub-ramas (filas) y ligas, ilimitadas, con el modelo de cuatro niveles.
5. Ligas por ID y por varias propiedades, por etapas aprobables, con conflictos resueltos por el usuario.
6. Vistas y métricas por capa: «Espacios» alimenta el tablero actual; «Empleados» da el total por edificio y nivel con
   desglose por sub-rama, contra los puestos del nivel, diferenciado del dato granular.
7. Resultado de cada liga: ligadas, faltantes y por qué, lista y visor 3D de lo que faltó.
8. Ctrl+Z / Ctrl+Y en todo lo anterior.
9. Todo se guarda en **un archivo de proyecto dentro de la carpeta**, para todo el equipo.
10. Exportar el User Text del `.3dm` a Excel, para quien quiera arrancar una tabla de espacios desde el modelo.

## No-metas

- Editar los Excel o el `.3dm`. Lo ligado vive solo en el archivo de proyecto.
- Más de cuatro niveles, o filtros de filas en el nivel 2 / elección de columnas en el nivel 3.
- Mezclar capas.
- Más capas de las dos de hoy en la interfaz (el modelo las admite).
- Que el HTML de SharePoint (repo privado) reciba estas funciones: la vista previa corre en un iframe aislado sin
  almacenamiento ni acceso a carpetas. Se congela tal como está.
- Edición simultánea en tiempo real.
- Leer DWG de plantas desde la app (llegan ya procesadas, ver §2).

## Anti-metas (sería un fracaso aunque funcione)

- Que algún dato del cliente quede en el repo público, en su historial o en el build de Pages.
- Que la madre cambie por cualquier acción del usuario.
- Que un número de nivel mezcle sin aviso lo granular (parcial) con el total del nivel.
- Que datos de personas aparezcan como características del espacio, o al revés.
- Que un valor en conflicto se resuelva en silencio.
- Que al reemplazar el Excel por una versión nueva haya que rehacer las recetas a mano.
- Que una liga se aplique sin que el usuario la vea y la apruebe.

## Restricciones

- **Navegador:** File System Access API (`showDirectoryPicker`, lectura y escritura) solo en Chrome y Edge. En otros:
  solo lectura con `<input webkitdirectory>`, sin guardar proyecto, con aviso.
- **Rutas de red:** se navega a la carpeta en el diálogo del sistema (incluidas UNC); no se puede abrir una ruta escrita.
- **Permiso entre sesiones:** el identificador de la carpeta se guarda en IndexedDB; al volver se confirma con un clic.
- **Volumen:** miles de filas × decenas de columnas; cientos a pocos miles de objetos en el `.3dm`.
- **Lectores existentes:** `rhino3dm` (WASM) y SheetJS (`xlsx`). Se reusan.
- **SheetJS no lee filtros de Tabla de Excel.** Las recetas se definen en la app.

## Enfoques considerados

**Dónde vive el código**

- **A. Repo público `campus-explorer`, vaciado y con historial reescrito (`push --force`) — elegido.** Único código
  vivo; el repo privado se congela como fuente del HTML de SharePoint.
- B. Seguir en el privado y exportar en cada versión: doble trabajo y riesgo de filtrar datos.
- C. Repo público nuevo: igual que A con link nuevo; sin ventaja.

**Cómo se guardan los subconjuntos**

- **Recetas — elegido.** El archivo de proyecto guarda columnas, filtros, filas ocultas y ligas; nunca copias de datos.
  Con un Excel nuevo todo se recalcula y la app muestra qué cambió.
- Copias de filas: congela datos y obliga a rehacer. Descartado.

**Tabla tipo Excel**

- **Propia, virtualizada — decisión del diseñador.** Filtros de casillas por columna como Excel (las librerías gratuitas
  no lo traen). Volumen chico.

## Decisiones del usuario

- Repo público `campus-explorer`, mismo link; app vacía; reescribir historial con force push.
- Abrir una carpeta entera; leer el `.3dm` y el Excel preguntando qué hoja.
- El `.3dm` pasa a tener solo ID; las características llegan por liga por ID.
- Un solo dataset madre; niveles: 1 madre, 2 columnas (eje Y), 3 filas (eje X), 4 liga.
- Dos tipos de liga: por ID, y por varias propiedades (Edificio + Nivel).
- Ligas por ID con filas repetidas que difieren → conflicto que el usuario resuelve (opción B).
- Capas separadas para espacios y personas, cada una con sus visualizaciones.
- Personas: capa «Empleados» con desglose por perfil; unidad de análisis edificio + nivel; flotantes solo en su nivel;
  granular incrustado cuando se puede y distinguido del total.
- Una fila puede quedar en varios espacios si el usuario lo indica.
- Ligas por etapas que se aprueban o cancelan; Ctrl+Z y Ctrl+Y.
- Archivo de proyecto en la carpeta, para el equipo.
- Plantas DWG: formato a elección del diseñador; el usuario solo cambia el `.3dm` y el Excel.

## Decisiones del diseñador (revisar)

- **Qué lleva la capa de conteo a la geometría:** total, desglose por sub-rama y un resumen con conteos de cada columna de
  la rama («Dirección: A 31 · B 12…»).
- **Si cambia el Excel:** lo aprobado se sigue mostrando con aviso («N filas nuevas, M que ya no están, K conflictos
  nuevos — revisar») y se reabre la liga con la diferencia. Nada se aplica sin aprobación.
- **Roles de columna** (en la liga): qué columna es el ID; cuáles son Nombre/tipo, Categoría, Número de asientos,
  Vicerrectoría, Dirección, CD Directivo, Reservable, Validación (lo que hoy lee el motor del User Text); en conteo,
  Edificio, Nivel, Tipo de uso + valor «flotante», perfil. Indicadores sin su rol marcado no se muestran.
- **Puestos del nivel:** la regla de puestos actual (`reglaPuesto` por Nombre) sobre la capa «Espacios». Parámetros de
  la calculadora al archivo de proyecto; lo propio del cliente (`EDIFICIO_ALIAS`, `tipologia` por edificio,
  `correcciones` con IDs, `zonasContenedoras`, `NIVELES` con nombres) se quita o queda genérico.
- **Sin liga a «Espacios» aprobada,** el motor usa el User Text del `.3dm` como hoy, para no quedarse vacío.
- **Columna llave de fila** de la madre (p. ej. el ID de la persona): se elige al crear la madre; sin ella, índice de fila
  con aviso (las filas ocultas no sobreviven a reordenamientos).
- La pila de deshacer no sobrevive a recargar la página.

## Diseño

### 1. Repo público vacío

- Commit inicial nuevo sin datos (`push --force` a `main`): fuera `datos/campus.b64`, `build:publico`, modo
  `sharepoint`, `hornear-datos.ts`, lectura de `_entrada/`, alias y reglas con nombres reales.
- `npm run build` → sitio estático; el workflow de Pages publica `dist/`.
- Prueba en CI: el build no contiene bloques de datos embebidos.

### 2. Carpeta de proyecto

Al abrir sin carpeta: bienvenida con «Abrir carpeta» (y «Reabrir <nombre>»).

| Archivo | Obligatorio | Uso |
|---|---|---|
| `*.3dm` | sí | Geometría + ID (User Text «ID»); otro User Text = dato anterior. Si hay varios, preguntar. |
| `*.xlsx` / `*.xls` | sí | Madres: archivo + hoja. |
| `plantas.json` | no | Plantas ya procesadas (formato actual de `scripts/plantas/armar.ts`). |
| `contexto.json` | no | Plano de conjunto simplificado. |
| `*.dxf` / `*.dwg` de bases | no | Contornos de edificios, como hoy. |
| `campus-explorer.proyecto.json` | lo crea la app | Madres, recetas, ligas, parámetros. |

Solo el primer nivel de la carpeta. `scripts/plantas/*` sigue en el repo (código sin datos) y produce `plantas.json` y
`contexto.json` desde los DWG; quien prepara la carpeta lo corre una vez.

### 3. Archivo de proyecto (`campus-explorer.proyecto.json`)

JSON legible, `"version": 1`:

- `modelo`: nombre del `.3dm` y huella.
- `madres[]`: `{ id, archivo, hoja, filaEncabezados, llaveFila, huella }`.
- `ramas[]`: `{ id, madre, nombre, columnas: string[] }`.
- `subramas[]`: `{ id, rama, nombre, filtros: { columna: { valores: string[], vacias: boolean } }, filasOcultas: valorLlave[] }`.
- `capas[]`: `{ id, nombre, clase: 'caracteristicas' | 'conteo' }` (hoy «Espacios» y «Empleados»).
- `ligas[]`: `{ id, subrama, capa, tipo: 'id' | 'propiedades', llaves: [{ columna, propiedad3dm, normalizacion }],
  llaveGranular?, roles, decisiones: [...conflictos resueltos], aprobada: { fecha, autor, huellaDatos, resultado } }`.
- `parametros`: los de la calculadora.
- `revision`: contador + fecha + autor (nombre que el usuario escribe una vez, en localStorage).

Guardado con retardo corto. Antes de escribir se relee la fecha de modificación; si otra persona lo cambió, no se
sobrescribe: «Recargar su versión» o «Guardar la mía como copia».

### 4. Ventana de datos

- Árbol: madre → ramas → sub-ramas → liga (icono con estado: sin liga / pendiente / aprobada / desactualizada).
- Madre: tabla de solo lectura.
- Rama: selector de columnas (casillas, buscar, reordenar) con la tabla resultante.
- Sub-rama: tabla de su rama con filtros tipo Excel por encabezado (valores con conteo, buscar, «(vacías)», «Seleccionar
  todo») y «Ocultar filas» sobre la selección. Contador «N de M filas». Indicadores de vacías por columna.
- Si el Excel cambia: recálculo y aviso con filas nuevas, filas que ya no están y filtros con valores que ya no existen.

### 5. Asistente de liga (por etapas, «Aprobar» / «Cancelar» en cada una)

1. Tipo (ID o propiedades), capa destino, llaves y roles; tabla de normalización propuesta.
2. Vista previa: ligadas / faltantes y por qué (sin valor, sin geometría, valor sin normalizar, ID duplicado en modelo);
   en conteo, cuántas con granular y cuántas flotantes. Lista y visor 3D resaltando lo que faltó.
3. Conflictos (liga por ID): valores distintos entre filas del mismo ID y contra lo anterior; elegir uno, o «el más
   frecuente» / «conservar anterior» / «usar nuevo» para todos los iguales.
4. Asignar a varios espacios (conteo, opcional).
5. Aprobar → se guarda en el archivo de proyecto. Cancelar en cualquier paso no cambia nada.

### 6. Vistas y métricas

- **Capa «Espacios»:** el tablero actual (área, puestos, colaboración, colores, Stats, comparador) leyendo las
  características ligadas.
- **Capa «Empleados»:** por edificio + nivel, total (sin duplicar), desglose por sub-rama, puestos del nivel y personas
  por puesto. Planta: banda fija con el total del nivel, espacios con dato granular pintados con su conteo, el resto en
  gris, chip «+N sin ubicar». 3D: etiqueta del total sobre cada losa. Totales por edificio y campus.
- Ficha de espacio en secciones separadas: **Características** (con lo anterior del `.3dm` si difiere) y **Personas**
  (granular + línea con el total del nivel).
- Métricas de nivel siempre con el total, nunca con lo granular.

### 7. Deshacer / rehacer

Pila de comandos en memoria para toda acción de los §4–§5. Ctrl+Z / Ctrl+Y (y Ctrl+Shift+Z) fuera de campos de texto;
dentro de un asistente retrocede un paso. Cada cambio se guarda en el archivo de proyecto.

### 8. Qué pasa con lo que ya existe

- `readPeople` y `RawPerson` se reemplazan por la capa «Empleados».
- El motor (`prepare.ts`, `metrics.ts`) deja de leer `attrs` del `.3dm` directo: lee un registro de características por
  espacio que viene de la capa «Espacios» o, en su defecto, del User Text.
- KPIs, filtros, Stats, comparador, plantas y 3D se conservan.

## Lo que queda al constructor

- Componentes y layout de la ventana de datos y del asistente, dentro del estilo visual actual.
- Hash de huella, detalle del JSON, retardo del guardado.
- Importador opcional de filtros de Tabla de Excel (`xl/tables/*.xml`) para crear sub-ramas iniciales; no es requisito.
- Pruebas: el motor (recetas, normalización, ligas, conflictos, métricas por nivel) es puro y se prueba con datos
  sintéticos dentro del repo.
