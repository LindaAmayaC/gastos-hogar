// Reglas de sincronización, sin red ni pantalla, para poder probarlas con `npm test`.
//
// Los datos se tratan como un mapa de piezas sueltas (un gasto, un gasto fijo, un salario…).
// Cada dispositivo sube solo las piezas que cambió, así dos teléfonos no se pisan entre sí.
//   ["casa","moneda"]            ["casa","salarios","2026-12"]
//   ["casa","fijos","<id>"]      ["mes","2026-12","<id>"]
import { mesDe } from './calculos.js';

const clave = (...partes) => JSON.stringify(partes);

// Firestore puede devolver los campos en otro orden: se comparan ordenados.
const ordenado = (v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])])) : v);
export const iguales = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));

export function aplanar(datos) {
  const mapa = new Map([
    [clave('casa', 'moneda'), datos.moneda],
    [clave('casa', 'reparto'), datos.reparto],
  ]);
  for (const [mes, monto] of Object.entries(datos.salarios)) mapa.set(clave('casa', 'salarios', mes), monto);
  for (const f of datos.fijos) mapa.set(clave('casa', 'fijos', f.id), f);
  for (const m of datos.movimientos) mapa.set(clave('mes', mesDe(m.fecha), m.id), m);
  return mapa;
}

export function armar(mapa) {
  const datos = { moneda: 'COP', reparto: [100], salarios: {}, fijos: [], movimientos: [] };
  // Por id: si dos teléfonos movieron el mismo gasto a meses distintos, queda uno solo.
  const movimientos = new Map();
  for (const k of [...mapa.keys()].sort()) {
    const [zona, campo, id] = JSON.parse(k);
    const valor = mapa.get(k);
    if (zona === 'mes') movimientos.set(id, valor);
    else if (campo === 'salarios') datos.salarios[id] = valor;
    else if (campo === 'fijos') datos.fijos.push(valor);
    else datos[campo] = valor;
  }
  // El id empieza por la hora de creación: ordenar por id es ordenar por antigüedad.
  datos.movimientos = [...movimientos.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  return datos;
}

// Piezas nuevas, cambiadas o borradas entre dos versiones.
export function diferencias(antes, despues) {
  const a = aplanar(antes);
  const b = aplanar(despues);
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter((k) => a.has(k) !== b.has(k) || !iguales(a.get(k), b.get(k)));
}

// Manda la nube, salvo en lo que este teléfono cambió y todavía no ha subido.
export function mezclar(remoto, local, pendientes) {
  const mapa = new Map(remoto);
  for (const k of pendientes) {
    if (local.has(k)) mapa.set(k, local.get(k));
    else mapa.delete(k);
  }
  return mapa;
}

// Al enlazar un dispositivo: lo que tiene y falta en la nube. Los valores de fábrica no cuentan;
// si no, un dispositivo vacío impondría "un solo pago" a otro que ya tiene su 30 % y 70 %.
export function faltantes(remoto, local) {
  const fabrica = aplanar(armar(new Map()));
  return [...local.keys()].filter((k) => !remoto.has(k) && !(fabrica.has(k) && iguales(fabrica.get(k), local.get(k))));
}

// Documentos de Firestore -> piezas. `meses` es { "2026-12": { movimientos: { id: {...} } } }.
export function leerDocumentos(casa, meses) {
  const mapa = new Map();
  for (const campo of ['moneda', 'reparto']) if (casa?.[campo] !== undefined) mapa.set(clave('casa', campo), casa[campo]);
  for (const campo of ['salarios', 'fijos']) {
    for (const [id, valor] of Object.entries(casa?.[campo] ?? {})) mapa.set(clave('casa', campo, id), valor);
  }
  for (const [mes, doc] of Object.entries(meses)) {
    for (const [id, valor] of Object.entries(doc.movimientos ?? {})) mapa.set(clave('mes', mes, id), valor);
  }
  return mapa;
}

// Piezas pendientes -> una escritura por documento, solo con los campos que cambiaron.
export function prepararEscrituras(pendientes, local, BORRAR) {
  const docs = new Map();
  for (const k of pendientes) {
    const [zona, a, b] = JSON.parse(k);
    const mes = zona === 'mes' ? a : null;
    const ruta = mes ? ['movimientos', b] : [a, b].filter((x) => x !== undefined);
    const doc = docs.get(mes) ?? { mes, datos: {}, campos: [] };
    const valor = local.has(k) ? local.get(k) : BORRAR;
    if (ruta.length === 1) doc.datos[ruta[0]] = valor;
    else (doc.datos[ruta[0]] ??= {})[ruta[1]] = valor;
    doc.campos.push(ruta);
    docs.set(mes, doc);
  }
  return [...docs.values()];
}
