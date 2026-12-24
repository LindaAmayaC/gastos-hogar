import test from 'node:test';
import assert from 'node:assert/strict';
import { aplanar, armar, diferencias, faltantes, iguales, leerDocumentos, mezclar, prepararEscrituras } from '../js/sincro.js';

const gasto = (id, monto, fecha) => ({ id, tipo: 'gasto', monto, fecha, nota: '', categoria: 'mercado' });
const base = {
  moneda: 'COP', reparto: [30, 70], salarios: { '2026-12': 100 },
  fijos: [{ id: 'f1', nombre: 'Luz', categoria: 'servicios', monto: 5, dia: 5, desde: '2026-12' }],
  movimientos: [gasto('a1', 10, '2026-11-30'), gasto('a2', 20, '2026-12-01')],
};

test('aplanar y armar no pierden nada', () => {
  assert.deepEqual(armar(aplanar(base)), base);
});

test('solo se marcan las piezas que cambian', () => {
  const nuevo = { ...base, movimientos: [gasto('a1', 10, '2026-12-02'), gasto('a2', 25, '2026-12-01')] };
  assert.deepEqual(diferencias(base, nuevo).sort(),
    ['["mes","2026-11","a1"]', '["mes","2026-12","a1"]', '["mes","2026-12","a2"]']);
  assert.deepEqual(diferencias(base, structuredClone(base)), []);
  assert.ok(iguales({ a: 1, b: { c: 1, d: 2 } }, { b: { d: 2, c: 1 }, a: 1 }));
});

test('dos teléfonos: se conservan los cambios de ambos', () => {
  const otro = { ...base, movimientos: [base.movimientos[1], gasto('b1', 7, '2026-12-03')] }; // borró a1 y agregó b1
  const mio = { ...base, movimientos: [...base.movimientos, gasto('c1', 9, '2026-12-04')] };
  const final = armar(mezclar(aplanar(otro), aplanar(mio), diferencias(base, mio)));
  assert.deepEqual(final.movimientos.map((m) => m.id), ['a2', 'b1', 'c1']);
});

test('un dispositivo vacío no impone sus valores de fábrica', () => {
  const vacio = aplanar({ moneda: 'COP', reparto: [100], salarios: {}, fijos: [], movimientos: [] });
  assert.deepEqual(faltantes(new Map(), vacio), []);
  const mio = aplanar(base);
  assert.deepEqual(armar(mezclar(new Map(), mio, faltantes(new Map(), mio))), base);
});

test('lo borrado sin internet no reaparece', () => {
  const mio = { ...base, movimientos: [base.movimientos[0]] };
  const final = armar(mezclar(aplanar(base), aplanar(mio), diferencias(base, mio)));
  assert.deepEqual(final.movimientos.map((m) => m.id), ['a1']);
});

test('un gasto movido a dos meses distintos no se duplica', () => {
  const mapa = new Map([['["mes","2026-11","x"]', gasto('x', 1, '2026-11-01')], ['["mes","2026-12","x"]', gasto('x', 1, '2026-12-01')]]);
  assert.equal(armar(mapa).movimientos.length, 1);
});

test('una escritura por documento, con borrados, y la lectura devuelve lo mismo', () => {
  const claves = [...aplanar(base).keys()];
  const docs = prepararEscrituras(claves, aplanar(base), 'BORRAR');
  assert.deepEqual(docs.map((d) => d.mes), [null, '2026-11', '2026-12']);
  const casa = docs[0].datos;
  const meses = Object.fromEntries(docs.slice(1).map((d) => [d.mes, d.datos]));
  assert.deepEqual(armar(leerDocumentos(casa, meses)), base);
  const [borrado] = prepararEscrituras(['["mes","2026-12","z"]'], aplanar(base), 'BORRAR');
  assert.deepEqual(borrado, { mes: '2026-12', datos: { movimientos: { z: 'BORRAR' } }, campos: [['movimientos', 'z']] });
  assert.equal(leerDocumentos(null, {}).size, 0);
});
