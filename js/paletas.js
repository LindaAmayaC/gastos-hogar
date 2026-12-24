// Los colores de cada paleta están en css/paletas.css; aquí, la lista y la elección guardada.
// index.html también lee estas claves, para pintar sin parpadeo.
const CLAVE = 'gastos-hogar:paleta';
const CLAVE_MODO = 'gastos-hogar:modo';
const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');

export const MODOS = [
  { id: 'auto', nombre: 'Automático', icono: '📱' },
  { id: 'claro', nombre: 'Claro', icono: '☀️' },
  { id: 'oscuro', nombre: 'Oscuro', icono: '🌙' },
];

export const PALETAS = [
  { grupo: 'Coloridas', opciones: [
    { id: 'fiesta', nombre: 'Fiesta', muestra: ['#4f2bc4', '#e8404f', '#ffc933', '#19c9a5'] },
    { id: 'tropical', nombre: 'Tropical', muestra: ['#00685c', '#d6336c', '#ffd43b', '#4cc9f0'] },
    { id: 'atardecer', nombre: 'Atardecer', muestra: ['#a81f5b', '#d9480f', '#ffb02e', '#ff8fa3'] },
    { id: 'marino', nombre: 'Marino', muestra: ['#102f5c', '#b85a1e', '#3d7cc9', '#d98242'] },
    { id: 'selva', nombre: 'Selva', muestra: ['#1f4a27', '#c4622d', '#e0a526', '#7fae4f'] },
    { id: 'carbon', nombre: 'Carbón', muestra: ['#1c2128', '#2d8ff0', '#ff8a3d', '#5d6875'] },
  ] },
  { grupo: 'Femeninas', opciones: [
    { id: 'rosa', nombre: 'Rosa', muestra: ['#c2226c', '#ff6fa5', '#ffb3d1', '#ffd166'] },
    { id: 'orquidea', nombre: 'Orquídea', muestra: ['#742583', '#c77dff', '#f7a8d8', '#ffc2a1'] },
    { id: 'ororosa', nombre: 'Oro rosa', muestra: ['#8c3f4c', '#e39a94', '#f3c5b5', '#e8c27a'] },
  ] },
  { grupo: 'Pasteles', opciones: [
    { id: 'algodon', nombre: 'Algodón', muestra: ['#fbc8e0', '#a9d8f5', '#d9c2f5', '#fff0a8'] },
    { id: 'menta', nombre: 'Menta', muestra: ['#b9efdc', '#ffc9b5', '#a5dff0', '#fff0a8'] },
    { id: 'durazno', nombre: 'Durazno', muestra: ['#ffd8bf', '#ffb8b8', '#d5c6f7', '#fff0a8'] },
  ] },
  { grupo: 'Minimalistas', opciones: [
    { id: 'grafito', nombre: 'Grafito', muestra: ['#26282c', '#8d9197', '#e9eaec'] },
    { id: 'bosque', nombre: 'Bosque', muestra: ['#2f5d4a', '#8fb3a1', '#e6ece7'] },
    { id: 'niebla', nombre: 'Niebla', muestra: ['#33506f', '#8fa9c4', '#e5ebf1'] },
    { id: 'cobre', nombre: 'Cobre', muestra: ['#4a2f20', '#cfa58a', '#efe8e2'] },
    { id: 'medianoche', nombre: 'Medianoche', muestra: ['#1a2344', '#8f9bc7', '#e6e9f1'] },
    { id: 'oliva', nombre: 'Oliva', muestra: ['#3d4124', '#a9ae82', '#eaebe0'] },
  ] },
];

const ids = PALETAS.flatMap((g) => g.opciones.map((p) => p.id));

export function paletaActual() {
  const guardada = localStorage.getItem(CLAVE);
  return ids.includes(guardada) ? guardada : 'fiesta';
}

export function modoActual() {
  const guardado = localStorage.getItem(CLAVE_MODO);
  return MODOS.some((m) => m.id === guardado) ? guardado : 'auto';
}

export function aplicarApariencia() {
  const modo = modoActual();
  const oscuro = modo === 'oscuro' || (modo === 'auto' && sistemaOscuro.matches);
  document.documentElement.dataset.paleta = paletaActual();
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  // La barra de estado del iPhone toma el color de fondo de la paleta.
  const fondo = getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim();
  document.querySelector('meta[name="theme-color"]').content = fondo;
}

export function elegirPaleta(id) {
  localStorage.setItem(CLAVE, id);
  aplicarApariencia();
}

export function elegirModo(id) {
  localStorage.setItem(CLAVE_MODO, id);
  aplicarApariencia();
}

sistemaOscuro.addEventListener('change', aplicarApariencia);
