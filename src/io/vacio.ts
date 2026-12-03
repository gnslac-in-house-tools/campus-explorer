// Módulo vacío para el build de SharePoint y la versión web: reemplaza dependencias que ahí no se usan
// (LibreDWG como URL, rhino3dm empaquetado fuera de SharePoint, y los módulos de Node que el pegamento de
// Emscripten solo pide al correr en Node). Ver los alias en vite.config.ts.
export default function noDisponible(): never {
  throw new Error('No disponible en esta versión')
}
