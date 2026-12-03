# Campus Explorer

Visor 3D y tablero de espacios de un campus universitario (Discovery & Analysis · staff y faculty): modelo 3D por
niveles, plantas arquitectónicas, filtros, cifras que siguen al filtro o a la selección, Stats con drill y un
comparador de equipos por vicerrectoría o dirección.

**App en línea:** https://gnslac-in-house-tools.github.io/campus-explorer/

## Datos

Los datos van ya procesados y anonimizados en `datos/campus.b64` (JSON en gzip + base64): espacios con su huella,
plantas limpias, contexto del campus y colaboradores con identificadores anónimos (P0001…). Los edificios usan claves
anónimas (Edificio 11, Edificio A…). Los archivos de origen (.3dm, .xlsx, .dxf y .dwg) no están en este repositorio.

## Correrla

```sh
npm ci
npm run build:publico          # un solo HTML con la app y los datos: dist-sharepoint/index.html
npx vite preview --outDir dist-sharepoint
```

`npm test` corre las pruebas del motor de métricas; las que leen los archivos de origen se saltan si no están.

## Estructura

- `src/engine/`: reglas de puestos, métricas (KPIs con su fórmula), jerarquías y parámetros.
- `src/io/`: lectores de .3dm, .xlsx, .dxf/.dwg y de las plantas y el contexto.
- `src/views/`: barra de filtros, franja de cifras, visor 3D (react-three-fiber), planta 2D, ficha, Stats y comparador.
- `scripts/plantas/`: extracción y alineación de las plantas desde los DWG (necesita los archivos de origen).
- `scripts/hornear-datos.ts`: arma el paquete de datos a partir de los archivos de origen.
