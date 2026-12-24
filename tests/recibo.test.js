import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretar } from '../js/recibo.js';

const leer = (t, o) => { const r = interpretar(t, { hoy: '2026-12-24', ...o }); return [r.monto, r.fecha, r.nota, r.categoria]; };

test('tiquete de supermercado: total, no efectivo ni cambio ni IVA', () => {
  assert.deepEqual(leer(`ALMACENES EXITO S.A.
NIT 890.900.608-9
Fecha: 23/12/2026 18:42
LECHE 1L 5.200
ARROZ 5KG 24.900
SUBTOTAL 30.100
IVA 1.430
TOTAL A PAGAR $ 31.530
EFECTIVO 50.000
CAMBIO 18.470`), [31530, '2026-12-23', 'Éxito', 'mercado']);
});
test('captura con el nombre del dato arriba y el valor abajo', () => {
  assert.deepEqual(leer(`9:41
¡Pago exitoso!
Para
Panaderia La Espiga
¿Cuánto?
$ 12.500,00
Fecha
22 de diciembre de 2026 a las 7:15 a. m.
Referencia
M12345678
Disponible
$ 1.250.000`), [12500, '2026-12-22', 'Panaderia La Espiga', 'mercado']);
});
test('mensaje del banco en una línea', () => {
  assert.deepEqual(leer('Bancolombia: Compraste $45.900,00 en RESTAURANTE EL BUEN SABOR con tu T.Deb *1234, el 21/12/2026 a las 13:05.'),
    [45900, '2026-12-21', 'Restaurante El Buen Sabor', 'restaurantes']);
});
test('mensaje del banco partido en varias líneas', () => {
  assert.equal(leer('Bancolombia: Compraste $145.900,00 en\nRESTAURANTE EL BUEN SABOR con tu\nT.Deb *1234, el 21/12/2026')[2], 'Restaurante El Buen Sabor');
});
test('"con éxito" no es el supermercado y "Uber Eats" no es transporte', () => {
  assert.deepEqual(leer('Transacción realizada con éxito\nUBER EATS\nTotal $ 38.200\nAyer, 8:10 p. m.'), [38200, '2026-12-23', 'Uber Eats', 'restaurantes']);
});
test('no usa la fecha de vencimiento ni el pago mínimo', () => {
  assert.deepEqual(leer('Enel Colombia\nFecha límite de pago 30/12/2026\nPago mínimo $ 900.000\nTotal a pagar $ 86.340\nFecha de emisión: 15 dic 2026'), [86340, '2026-12-15', 'Enel', 'servicios']);
});
test('monedas con decimales', () => {
  assert.deepEqual(leer('Starbucks\n2026-12-20\nTotal 1,234.56', { decimales: 2 }), [1234.56, '2026-12-20', 'Starbucks', 'restaurantes']);
  assert.equal(leer('Total $ 12,5', { decimales: 2 })[0], 12.5);
});
test('meses completos o cortos, y productos que empiezan como un mes', () => {
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  meses.forEach((m, i) => {
    const iso = `2026-${String(i + 1).padStart(2, '0')}-05`;
    assert.equal(leer(`5 de ${m} de 2026`)[1], iso);
    assert.equal(leer(`5 ${m.slice(0, 3)}. 2026`)[1], iso);
    assert.equal(leer(`5 ${m.slice(0, 3)}`)[1], iso);
  });
  assert.equal(leer('1 Mayonesa 5.200\n3 Mariscos 9.000')[1], undefined);
});
test('sin datos útiles no inventa nada', () => {
  assert.deepEqual(leer('Tel 601 234 5678\nNIT 900.123.456-7\n28/12/2026'), [undefined, undefined, undefined, undefined]);
  assert.deepEqual(leer(''), [undefined, undefined, undefined, undefined]);
});
