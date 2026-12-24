// Lógica pura: no toca el DOM ni el almacenamiento, por eso se puede probar con `npm test`.

export const CATEGORIAS = [
  { id: 'mercado', nombre: 'Mercado', icono: '🛒', color: '#00b894' },
  { id: 'vivienda', nombre: 'Vivienda', icono: '🏠', color: '#6a4ce2' },
  { id: 'servicios', nombre: 'Servicios', icono: '💡', color: '#f2a600' },
  { id: 'transporte', nombre: 'Transporte', icono: '🚗', color: '#257de0' },
  { id: 'salud', nombre: 'Salud', icono: '💊', color: '#ec4647' },
  { id: 'restaurantes', nombre: 'Comer fuera', icono: '🍽️', color: '#f47230' },
  { id: 'educacion', nombre: 'Educación', icono: '📚', color: '#0aa5c9' },
  { id: 'ocio', nombre: 'Ocio', icono: '🎬', color: '#d63fa6' },
  { id: 'ropa', nombre: 'Ropa', icono: '👕', color: '#ee7fac' },
  { id: 'mascotas', nombre: 'Mascotas', icono: '🐾', color: '#a8714a' },
  { id: 'deudas', nombre: 'Deudas', icono: '💳', color: '#4a5fc1' },
  { id: 'otros', nombre: 'Otros', icono: '📦', color: '#7d8796' },
];

// Tipos de ingreso adicional (todo lo que no es el salario).
export const FUENTES = [
  { id: 'freelance', nombre: 'Freelance', icono: '💻', color: '#6a4ce2' },
  { id: 'venta', nombre: 'Venta', icono: '🏷️', color: '#f47230' },
  { id: 'prima', nombre: 'Prima o bono', icono: '🎉', color: '#d63fa6' },
  { id: 'regalo', nombre: 'Regalo', icono: '🎁', color: '#ec4647' },
  { id: 'arriendo', nombre: 'Arriendo', icono: '🔑', color: '#257de0' },
  { id: 'intereses', nombre: 'Intereses', icono: '🏦', color: '#00b894' },
  { id: 'reembolso', nombre: 'Reembolso', icono: '↩️', color: '#0aa5c9' },
  { id: 'otro', nombre: 'Otro', icono: '➕', color: '#7d8796' },
];

export const TIPOS = ['gasto', 'salario', 'otro'];

export const categoriaDe = (id) =>
  CATEGORIAS.find((c) => c.id === id) ?? CATEGORIAS[CATEGORIAS.length - 1];

// Si falta el tipo o no se reconoce, cuenta como "Otro".
export const fuenteDe = (id) => FUENTES.find((f) => f.id === id) ?? FUENTES[FUENTES.length - 1];

// Fechas en hora local ('2026-12-23'). toISOString usa UTC y de noche cambiaría el día.
export function fechaISO(d = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export const mesDe = (fecha) => fecha.slice(0, 7);

export function moverMes(mes, pasos) {
  const [a, m] = mes.split('-').map(Number);
  return mesDe(fechaISO(new Date(a, m - 1 + pasos, 1)));
}

const sumar = (lista) => lista.reduce((t, m) => t + m.monto, 0);

// El salario acordado se guarda solo en el mes en que cambia y vale para los siguientes.
// Así, un aumento no altera las estadísticas de meses anteriores.
export function salarioAcordado(salarios, mes) {
  const previo = Object.keys(salarios).filter((m) => m <= mes).sort().pop();
  return previo ? salarios[previo] : 0;
}

export function resumenMes({ movimientos, salarios }, mes) {
  const delMes = movimientos.filter((m) => mesDe(m.fecha) === mes);
  const gastado = sumar(delMes.filter((m) => m.tipo === 'gasto'));
  const salarioRecibido = sumar(delMes.filter((m) => m.tipo === 'salario'));
  const otros = sumar(delMes.filter((m) => m.tipo === 'otro'));
  const acordado = salarioAcordado(salarios, mes);
  const ingresos = salarioRecibido + otros;
  const salarioPendiente = Math.max(0, acordado - salarioRecibido);

  let estadoSalario = 'pendiente';
  if (acordado === 0) estadoSalario = 'sin-definir';
  else if (salarioRecibido >= acordado) estadoSalario = 'completo';
  else if (salarioRecibido > 0) estadoSalario = 'parcial';

  // Hacia abajo: 99,6 % recibido no debe mostrarse como 100 %.
  const porcentajeSalario = acordado
    ? Math.min(100, Math.floor((salarioRecibido / acordado) * 100))
    : 0;

  return {
    gastado, salarioRecibido, otros, acordado, ingresos, salarioPendiente,
    estadoSalario, porcentajeSalario,
    disponible: ingresos - gastado,
    disponibleConPendiente: ingresos + salarioPendiente - gastado,
  };
}

// Los dos pagos del mes cuando el salario llega cada 15 días (reparto [30, 70]).
// `monto` es lo recibido si ya se registró, o lo que se espera si falta.
export function cuotasMes(datos, mes, decimales = 0) {
  if (datos.reparto.length < 2) return [];
  const { acordado, salarioPendiente } = resumenMes(datos, mes);
  const pagos = datos.movimientos.filter((m) => m.tipo === 'salario' && mesDe(m.fecha) === mes);
  const recibido = [1, 2].map((n) => sumar(pagos.filter((p) => p.cuota === n)));
  const redondear = (n) => Math.round(n * 10 ** decimales) / 10 ** decimales;
  return datos.reparto.map((porcentaje, i) => {
    const pagada = recibido[i] > 0;
    // Si la otra cuota ya llegó, esta es todo lo que falta: así la suma siempre da el 100 %.
    const esperado = recibido[1 - i] > 0 ? salarioPendiente
      : Math.min(redondear((acordado * porcentaje) / 100), salarioPendiente);
    return { cuota: i + 1, porcentaje, pagada, monto: pagada ? recibido[i] : esperado };
  });
}

// Gastos fijos del mes. "Pagado" no se guarda aparte: lo está si hay un gasto de ese mes ligado a él,
// así que borrar el pago lo devuelve a pendiente y cada mes empieza de nuevo sin hacer nada.
export function fijosMes({ movimientos, fijos }, mes, hoy = fechaISO()) {
  const [a, m] = mes.split('-').map(Number);
  const ultimoDia = new Date(a, m, 0).getDate();
  const pronto = (() => { const [x, y, z] = hoy.split('-').map(Number); return fechaISO(new Date(x, y - 1, z + 3)); })();
  const lista = fijos.filter((f) => f.desde <= mes).map((f) => {
    const pagos = movimientos.filter((p) => p.tipo === 'gasto' && p.fijo === f.id && mesDe(p.fecha) === mes);
    const vence = fechaISO(new Date(a, m - 1, Math.min(f.dia, ultimoDia)));
    let estado = 'pendiente';
    if (pagos.length) estado = 'pagado';
    else if (vence < hoy) estado = 'vencido';
    else if (vence <= pronto) estado = 'pronto';
    return { ...f, vence, estado, pagoId: pagos[0]?.id, valor: pagos.length ? sumar(pagos) : f.monto };
  }).sort((x, y) => (x.estado === 'pagado') - (y.estado === 'pagado') || x.vence.localeCompare(y.vence));
  const total = (pagado) => lista.reduce((t, f) => t + ((f.estado === 'pagado') === pagado ? f.valor : 0), 0);
  return { lista, pagado: total(true), pendiente: total(false), pagados: lista.filter((f) => f.estado === 'pagado').length };
}

function agrupar(movimientos, mes, tipo, opciones, buscar) {
  const lista = movimientos.filter((m) => m.tipo === tipo && mesDe(m.fecha) === mes);
  const total = sumar(lista);
  return opciones
    .map((c) => ({ ...c, monto: sumar(lista.filter((m) => buscar(m.categoria).id === c.id)) }))
    .filter((c) => c.monto > 0)
    .map((c) => ({ ...c, porcentaje: (c.monto / total) * 100 }))
    .sort((a, b) => b.monto - a.monto);
}

export const gastosPorCategoria = (movimientos, mes) => agrupar(movimientos, mes, 'gasto', CATEGORIAS, categoriaDe);
export const adicionalesPorFuente = (movimientos, mes) => agrupar(movimientos, mes, 'otro', FUENTES, fuenteDe);

export function historial(datos, mes, cantidad = 6) {
  return Array.from({ length: cantidad }, (_, i) => {
    const m = moverMes(mes, i - cantidad + 1);
    const { ingresos, gastado } = resumenMes(datos, m);
    return { mes: m, ingresos, gastado };
  });
}

// En el mes actual se divide entre los días transcurridos, no entre todo el mes.
export function promedioDiario(gastado, mes, hoy = fechaISO()) {
  const [a, m] = mes.split('-').map(Number);
  const dias = mes === mesDe(hoy) ? Number(hoy.slice(8)) : new Date(a, m, 0).getDate();
  return gastado / dias;
}

// Los montos se escriben solo con dígitos: en USD, "1234" es 12,34 (como en las apps de banco).
export function leerMonto(texto, decimales) {
  const digitos = String(texto).replace(/\D/g, '').slice(0, 12);
  return digitos ? Number(digitos) / 10 ** decimales : 0;
}

const fechaValida = (f) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const [a, m, d] = f.split('-').map(Number);
  return fechaISO(new Date(a, m - 1, d)) === f;
};

// Valida una copia antes de reemplazar los datos. Lanza un error si algo no cuadra.
export function validarDatos(entrada, monedas) {
  if (!entrada || !Array.isArray(entrada.movimientos) || typeof entrada.salarios !== 'object' || !entrada.salarios) {
    throw new Error('El archivo no es una copia de esta app');
  }
  const montoValido = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  const movimientos = entrada.movimientos.map((m) => {
    if (!m || !TIPOS.includes(m.tipo) || !montoValido(m.monto) || !fechaValida(m.fecha)) {
      throw new Error('La copia tiene movimientos dañados');
    }
    return {
      id: String(m.id), tipo: m.tipo, monto: m.monto, fecha: m.fecha,
      nota: String(m.nota ?? '').slice(0, 80),
      ...(m.tipo === 'gasto' && { categoria: categoriaDe(m.categoria).id }),
      ...(m.tipo === 'gasto' && m.fijo && { fijo: String(m.fijo) }),
      ...(m.tipo === 'salario' && [1, 2].includes(m.cuota) && { cuota: m.cuota }),
      ...(m.tipo === 'otro' && { categoria: fuenteDe(m.categoria).id }),
    };
  });
  if (new Set(movimientos.map((m) => m.id)).size !== movimientos.length) {
    throw new Error('La copia tiene movimientos repetidos');
  }
  const salarios = {};
  for (const [mes, monto] of Object.entries(entrada.salarios)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || !montoValido(monto)) {
      throw new Error('La copia tiene salarios dañados');
    }
    salarios[mes] = monto;
  }
  // Las copias anteriores no traen gastos fijos.
  const fijos = (Array.isArray(entrada.fijos) ? entrada.fijos : []).map((f) => {
    if (!f || !f.id || !montoValido(f.monto) || !Number.isInteger(f.dia) || f.dia < 1 || f.dia > 31
      || !/^\d{4}-(0[1-9]|1[0-2])$/.test(f.desde) || !String(f.nombre ?? '').trim()) {
      throw new Error('La copia tiene gastos fijos dañados');
    }
    return { id: String(f.id), nombre: String(f.nombre).slice(0, 40), categoria: categoriaDe(f.categoria).id, monto: f.monto, dia: f.dia, desde: f.desde };
  });
  if (new Set(fijos.map((f) => f.id)).size !== fijos.length) throw new Error('La copia tiene gastos fijos repetidos');
  // Las copias anteriores no traen reparto: equivalen a un solo pago.
  const [a, b] = Array.isArray(entrada.reparto) ? entrada.reparto : [];
  const reparto = Number.isInteger(a) && a > 0 && a < 100 && a + b === 100 ? [a, b] : [100];
  return { reparto, moneda: monedas.includes(entrada.moneda) ? entrada.moneda : 'COP', movimientos, salarios, fijos };
}
