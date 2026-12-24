// Los datos viven aquí, en el teléfono. Si hay cuenta, nube.js los sincroniza con Firebase.
import { validarDatos } from './calculos.js';
import { aplanar, armar, diferencias, faltantes, iguales, mezclar } from './sincro.js';

const CLAVE = 'gastos-hogar:v1';
// Lista de piezas por subir. Existe solo si el teléfono ya está enlazado con la nube.
const CLAVE_PENDIENTES = 'gastos-hogar:pendientes';
const CLAVE_DUENO = 'gastos-hogar:cuenta'; // a qué cuenta pertenecen los datos de este teléfono

export const MONEDAS = {
  COP: { nombre: 'Peso colombiano', decimales: 0 },
  USD: { nombre: 'Dólar', decimales: 2 },
  EUR: { nombre: 'Euro', decimales: 2 },
  MXN: { nombre: 'Peso mexicano', decimales: 2 },
  PEN: { nombre: 'Sol peruano', decimales: 2 },
  CLP: { nombre: 'Peso chileno', decimales: 0 },
};

const vacio = () => ({ moneda: 'COP', reparto: [100], movimientos: [], salarios: {}, fijos: [] });

function cargar() {
  const texto = localStorage.getItem(CLAVE);
  if (!texto) return vacio();
  try {
    return validarDatos(JSON.parse(texto), Object.keys(MONEDAS));
  } catch {
    // No perder nada: se aparta lo ilegible antes de empezar de cero.
    localStorage.setItem(`${CLAVE}:ilegible`, texto);
    return vacio();
  }
}

export let datos = cargar();

// Guarda primero y solo entonces cambia lo que se ve; si el iPhone no tiene espacio, lanza error.
function guardar(nuevos) {
  // Lo pendiente se anota antes: si algo falla después, sobra una subida, pero no se pierde un cambio.
  if (enlazada()) anotar([...pendientes(), ...diferencias(datos, nuevos)]);
  escribir(nuevos);
  alGuardarLocal();
}

function escribir(nuevos) {
  localStorage.setItem(CLAVE, JSON.stringify(nuevos));
  datos = nuevos;
}

let alGuardarLocal = () => {};
export function avisarAlGuardar(f) { alGuardarLocal = f; }

// --- Sincronización ---
export const enlazada = () => localStorage.getItem(CLAVE_PENDIENTES) !== null;
export const dueno = () => localStorage.getItem(CLAVE_DUENO);
export const pendientes = () => JSON.parse(localStorage.getItem(CLAVE_PENDIENTES) ?? '[]');
const anotar = (claves) => localStorage.setItem(CLAVE_PENDIENTES, JSON.stringify([...new Set(claves)]));

// Mezcla lo que hay en la nube con lo de este teléfono. Devuelve true si algo cambió aquí.
// `sinEstrenar`: en la nube no existe ningún documento, ni siquiera vacío.
export function recibir(remoto, sinEstrenar, cuenta) {
  const local = aplanar(datos);
  let porSubir = pendientes();
  // Primera vez (o alguien borró la base): se conserva lo de ambos lados y se sube lo que falte allá.
  if (!enlazada() || sinEstrenar) porSubir = [...porSubir, ...faltantes(remoto, local)];
  const nuevos = validarDatos(armar(mezclar(remoto, local, porSubir)), Object.keys(MONEDAS));
  const cambio = diferencias(datos, nuevos).length > 0;
  if (cambio) escribir(nuevos);
  localStorage.setItem(CLAVE_DUENO, cuenta);
  anotar(porSubir);
  return cambio;
}

// Quita de pendientes lo que ya subió, salvo que haya cambiado mientras subía.
export function marcarSubidos(claves, enviado) {
  const local = aplanar(datos);
  const listas = new Set(claves.filter((k) => local.has(k) === enviado.has(k) && iguales(local.get(k), enviado.get(k))));
  anotar(pendientes().filter((k) => !listas.has(k)));
}

export function desenlazar() {
  localStorage.removeItem(CLAVE_PENDIENTES);
  localStorage.removeItem(CLAVE_DUENO);
  escribir(vacio());
}

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function guardarMovimiento(mov) {
  const movimientos = mov.id
    ? datos.movimientos.map((m) => (m.id === mov.id ? mov : m))
    : [...datos.movimientos, { ...mov, id: nuevoId() }];
  guardar({ ...datos, movimientos });
}

export function eliminarMovimiento(id) {
  guardar({ ...datos, movimientos: datos.movimientos.filter((m) => m.id !== id) });
}

export function definirSalario(mes, monto, reparto) {
  guardar({ ...datos, reparto, salarios: { ...datos.salarios, [mes]: monto } });
}

export function guardarFijo(fijo) {
  const fijos = fijo.id
    ? datos.fijos.map((f) => (f.id === fijo.id ? fijo : f))
    : [...datos.fijos, { ...fijo, id: nuevoId() }];
  guardar({ ...datos, fijos });
}

// Los pagos ya hechos se quedan en la lista de gastos.
export function eliminarFijo(id) {
  guardar({ ...datos, fijos: datos.fijos.filter((f) => f.id !== id) });
}

export function pagarFijo(fijo, { monto, fecha, actualizar }) {
  const pago = { id: nuevoId(), tipo: 'gasto', monto, fecha, nota: fijo.nombre, categoria: fijo.categoria, fijo: fijo.id };
  guardar({
    ...datos,
    movimientos: [...datos.movimientos, pago],
    fijos: actualizar ? datos.fijos.map((f) => (f.id === fijo.id ? { ...f, monto } : f)) : datos.fijos,
  });
}

export function cambiarMoneda(moneda) {
  guardar({ ...datos, moneda });
}

export function restaurar(texto) {
  guardar(validarDatos(JSON.parse(texto), Object.keys(MONEDAS)));
}
