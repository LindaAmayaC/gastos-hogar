import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adicionalesPorFuente, cuotasMes, fechaISO, fijosMes, gastosPorCategoria, historial, leerMonto, moverMes,
  promedioDiario, resumenMes, salarioAcordado, validarDatos,
} from '../js/calculos.js';

const mov = (tipo, monto, fecha, categoria) => ({ id: `${tipo}${monto}${fecha}`, tipo, monto, fecha, categoria, nota: '' });
const datos = {
  salarios: { '2026-11': 3000000 },
  movimientos: [
    mov('salario', 1500000, '2026-12-15'),
    mov('gasto', 200000, '2026-12-16', 'mercado'),
    mov('gasto', 600000, '2026-12-17', 'vivienda'),
    mov('gasto', 999, '2026-11-30', 'ocio'),
  ],
};

test('salario parcial: distingue lo que hay de lo que falta', () => {
  const r = resumenMes(datos, '2026-12');
  assert.equal(r.estadoSalario, 'parcial');
  assert.equal(r.porcentajeSalario, 50);
  assert.equal(r.disponible, 700000);
  assert.equal(r.salarioPendiente, 1500000);
  assert.equal(r.disponibleConPendiente, 2200000);
});

test('dos pagos completan el 100 %', () => {
  const r = resumenMes({ ...datos, movimientos: [...datos.movimientos, mov('salario', 1500000, '2026-12-30')] }, '2026-12');
  assert.equal(r.estadoSalario, 'completo');
  assert.equal(r.porcentajeSalario, 100);
  assert.equal(r.salarioPendiente, 0);
});

test('salario cada 15 días: 30 % y luego 70 %', () => {
  const base = { reparto: [30, 70], salarios: { '2026-12': 3200000 }, movimientos: [] };
  const ver = (d) => cuotasMes(d, '2026-12').map((c) => [c.pagada, c.monto]);
  assert.deepEqual(ver(base), [[false, 960000], [false, 2240000]]);
  const una = { ...base, movimientos: [{ ...mov('salario', 960000, '2026-12-15'), cuota: 1 }] };
  assert.deepEqual(ver(una), [[true, 960000], [false, 2240000]]);
  assert.equal(resumenMes(una, '2026-12').porcentajeSalario, 30);
  const dos = { ...base, movimientos: [...una.movimientos, { ...mov('salario', 2240000, '2026-12-30'), cuota: 2 }] };
  assert.equal(resumenMes(dos, '2026-12').estadoSalario, 'completo');
  assert.deepEqual(cuotasMes({ ...base, reparto: [100] }, '2026-12'), []);
});

test('las dos cuotas suman el salario exacto aunque haya redondeo', () => {
  const d = { reparto: [33, 67], salarios: { '2026-12': 1000001 }, movimientos: [] };
  const primera = cuotasMes(d, '2026-12')[0].monto;
  const segunda = cuotasMes({ ...d, movimientos: [{ ...mov('salario', primera, '2026-12-15'), cuota: 1 }] }, '2026-12')[1].monto;
  assert.equal(primera + segunda, 1000001);
});

test('el reparto se conserva en las copias y las antiguas valen como un solo pago', () => {
  const leer = (extra) => validarDatos({ salarios: {}, movimientos: [], ...extra }, ['COP']).reparto;
  assert.deepEqual(leer({ reparto: [30, 70] }), [30, 70]);
  assert.deepEqual(leer({}), [100]);
  assert.deepEqual(leer({ reparto: [30, 90] }), [100]);
});

test('gastos fijos: estados, valor real pagado y reinicio cada mes', () => {
  const fijo = (id, monto, dia, desde = '2026-11') => ({ id, nombre: id, categoria: 'servicios', monto, dia, desde });
  const d = {
    fijos: [fijo('luz', 100, 5), fijo('agua', 50, 10), fijo('tc', 300, 25), fijo('net', 80, 31), fijo('nuevo', 10, 1, '2026-12')],
    movimientos: [{ ...mov('gasto', 120, '2026-12-04', 'servicios'), fijo: 'luz' }],
  };
  const dic = fijosMes(d, '2026-12', '2026-12-23');
  assert.deepEqual(dic.lista.map((f) => [f.id, f.estado]),
    [['nuevo', 'vencido'], ['agua', 'vencido'], ['tc', 'pronto'], ['net', 'pendiente'], ['luz', 'pagado']]);
  assert.deepEqual([dic.pagado, dic.pendiente, dic.pagados], [120, 440, 1]);
  const nov = fijosMes(d, '2026-11', '2026-11-01');
  assert.equal(nov.pagados, 0);
  assert.equal(nov.lista.length, 4);
  assert.equal(nov.lista.at(-1).vence, '2026-11-30');
  const copia = validarDatos({ salarios: {}, ...d }, ['COP']);
  assert.deepEqual(copia.fijos, d.fijos);
  assert.equal(copia.movimientos[0].fijo, 'luz');
  assert.deepEqual(validarDatos({ salarios: {}, movimientos: [] }, ['COP']).fijos, []);
  assert.throws(() => validarDatos({ salarios: {}, movimientos: [], fijos: [fijo('x', 5, 32)] }, ['COP']));
});

test('casi completo no se muestra como 100 %', () => {
  const r = resumenMes({ salarios: { '2026-12': 1000 }, movimientos: [mov('salario', 999, '2026-12-01')] }, '2026-12');
  assert.equal(r.porcentajeSalario, 99);
});

test('otros ingresos suman al disponible pero no al salario', () => {
  const r = resumenMes({ salarios: { '2026-12': 1000 }, movimientos: [mov('otro', 500, '2026-12-01')] }, '2026-12');
  assert.equal(r.estadoSalario, 'pendiente');
  assert.equal(r.disponible, 500);
});

test('ingresos adicionales por tipo; los antiguos sin tipo van a "Otro"', () => {
  const movs = [mov('otro', 300, '2026-12-01', 'freelance'), mov('otro', 100, '2026-12-02'), mov('gasto', 50, '2026-12-02', 'otros')];
  assert.deepEqual(adicionalesPorFuente(movs, '2026-12').map((f) => [f.id, f.monto, f.porcentaje]),
    [['freelance', 300, 75], ['otro', 100, 25]]);
  const copia = validarDatos({ salarios: {}, movimientos: movs, moneda: 'COP' }, ['COP']);
  assert.deepEqual(copia.movimientos.map((m) => m.categoria), ['freelance', 'otro', 'otros']);
});

test('un aumento no cambia los meses anteriores', () => {
  const s = { '2026-01': 100, '2026-06': 150 };
  assert.equal(salarioAcordado(s, '2025-12'), 0);
  assert.equal(salarioAcordado(s, '2026-05'), 100);
  assert.equal(salarioAcordado(s, '2026-09'), 150);
});

test('categorías ordenadas y con porcentaje', () => {
  assert.deepEqual(gastosPorCategoria(datos.movimientos, '2026-12').map((c) => [c.id, c.porcentaje]),
    [['vivienda', 75], ['mercado', 25]]);
});

test('meses, historial y promedio', () => {
  assert.equal(moverMes('2026-01', -1), '2025-12');
  assert.equal(moverMes('2026-12', 1), '2027-01');
  assert.deepEqual(historial(datos, '2026-12', 2).map((h) => h.gastado), [999, 800000]);
  assert.equal(promedioDiario(1000, '2026-12', '2026-12-10'), 100);
  assert.equal(promedioDiario(3000, '2026-11', '2026-12-10'), 100);
  assert.equal(fechaISO(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('lee montos con y sin decimales', () => {
  assert.equal(leerMonto('$ 1.250.000', 0), 1250000);
  assert.equal(leerMonto('12,34', 2), 12.34);
  assert.equal(leerMonto('', 0), 0);
});

test('rechaza copias dañadas', () => {
  const monedas = ['COP'];
  assert.throws(() => validarDatos({}, monedas));
  assert.throws(() => validarDatos({ salarios: {}, movimientos: [mov('gasto', '5', '2026-12-01')] }, monedas));
  assert.throws(() => validarDatos({ salarios: {}, movimientos: [mov('gasto', 5, '2026-02-31')] }, monedas));
  assert.equal(validarDatos({ ...datos, moneda: 'COP' }, monedas).movimientos.length, 4);
});
