// Único archivo que sabe dónde se guardan los datos.
// Para sincronizar entre dos teléfonos, aquí se cambiaría localStorage por una base en la nube.
import { validarDatos } from './calculos.js';

const CLAVE = 'gastos-hogar:v1';

export const MONEDAS = {
  COP: { nombre: 'Peso colombiano', decimales: 0 },
  USD: { nombre: 'Dólar', decimales: 2 },
  EUR: { nombre: 'Euro', decimales: 2 },
  MXN: { nombre: 'Peso mexicano', decimales: 2 },
  PEN: { nombre: 'Sol peruano', decimales: 2 },
  CLP: { nombre: 'Peso chileno', decimales: 0 },
};

const vacio = () => ({ moneda: 'COP', reparto: [100], movimientos: [], salarios: {} });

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
  localStorage.setItem(CLAVE, JSON.stringify(nuevos));
  datos = nuevos;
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

export function cambiarMoneda(moneda) {
  guardar({ ...datos, moneda });
}

export function restaurar(texto) {
  guardar(validarDatos(JSON.parse(texto), Object.keys(MONEDAS)));
}
