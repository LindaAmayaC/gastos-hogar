// Formularios que suben desde abajo.
import { CATEGORIAS, cuotasMes, fechaISO, fuenteDe, FUENTES, leerMonto, mesDe, resumenMes } from './calculos.js';
import { datos, definirSalario, eliminarFijo, eliminarMovimiento, guardarFijo, guardarMovimiento, pagarFijo } from './datos.js';
import { decimales, dinero, esc, nombreMes, numero } from './formato.js';

const hoja = document.querySelector('#hoja');
let alGuardar = () => {};
export function conectar(opciones) { ({ alGuardar } = opciones); }

const campoMonto = (etiqueta, valor = 0) => `<label class="campo">${etiqueta}
  <input class="monto num" name="monto" inputmode="numeric" autocomplete="off" placeholder="0" value="${valor ? numero(valor) : ''}"></label>`;

const campoFecha = (valor) => `<label class="campo">Fecha
  <input type="date" name="fecha" required max="${fechaISO()}" value="${valor}"></label>`;

function fechaInicial(mes) {
  const hoy = fechaISO();
  if (mes === mesDe(hoy)) return hoy;
  const [a, m] = mes.split('-').map(Number);
  return fechaISO(new Date(a, m, 0));
}

function abrir(titulo, cuerpo, guardar) {
  hoja.innerHTML = `<form novalidate>
    <div class="cabecera"><button type="button" data-cerrar>Cancelar</button><h2 id="hoja-titulo">${titulo}</h2><button type="submit">Guardar</button></div>
    ${cuerpo}<p class="error" role="alert"></p></form>`;
  const form = hoja.querySelector('form');
  const error = form.querySelector('.error');
  form.addEventListener('input', (e) => {
    error.textContent = '';
    if (e.target.matches('.monto')) {
      const n = leerMonto(e.target.value, decimales());
      e.target.value = n ? numero(n) : '';
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const campos = Object.fromEntries(new FormData(form));
    const valores = { ...campos, monto: leerMonto(campos.monto ?? '', decimales()) };
    try {
      const mensaje = guardar(valores);
      hoja.close();
      alGuardar(valores.fecha, mensaje);
    } catch (err) {
      error.textContent = err.name === 'QuotaExceededError' ? 'No hay espacio para guardar en este teléfono.' : err.message;
    }
  });
  hoja.showModal();
  hoja.scrollTop = 0;
  return form;
}

hoja.addEventListener('click', (e) => {
  if (e.target === hoja || e.target.closest('[data-cerrar]')) hoja.close();
});

function alEliminar(form, eliminar) {
  form.querySelector('[data-eliminar]')?.addEventListener('click', (e) => {
    if (!e.target.dataset.seguro) {
      e.target.dataset.seguro = '1';
      e.target.textContent = 'Toca otra vez para eliminar';
      return;
    }
    eliminar();
    hoja.close();
    alGuardar(null, 'Eliminado');
  });
}

function exigir({ monto, fecha }, conFecha = true) {
  if (!monto) throw new Error('Escribe un monto mayor que cero.');
  if (conFecha && !fecha) throw new Error('Elige una fecha.');
  if (conFecha && fecha > fechaISO()) throw new Error('La fecha no puede ser futura.');
}

export function hojaMovimiento({ tipo, mes, mov }) {
  const esGasto = tipo === 'gasto';
  const opciones = { gasto: CATEGORIAS, otro: FUENTES }[tipo];
  const elegida = tipo === 'otro' && mov ? fuenteDe(mov.categoria).id : mov?.categoria;
  const nombre = { gasto: 'gasto', salario: 'pago', otro: 'ingreso' }[tipo];
  const form = abrir(`${mov ? 'Editar' : 'Nuevo'} ${nombre}`, `
    ${campoMonto('Monto', mov?.monto)}
    ${opciones ? `<fieldset><legend>${esGasto ? 'Categoría' : '¿De dónde viene?'}</legend><div class="cats">${opciones.map((c, i) => `
      <label class="opcion" style="--c:${c.color}"><input type="radio" name="categoria" value="${c.id}" ${(mov ? elegida === c.id : i === 0) ? 'checked' : ''}><b aria-hidden="true">${c.icono}</b>${c.nombre}</label>`).join('')}</div></fieldset>` : ''}
    <label class="campo">Nota (opcional)<input name="nota" maxlength="80" autocomplete="off" placeholder="${esGasto ? 'Ej.: compra de la semana' : 'Ej.: página web para un cliente'}" value="${esc(mov?.nota ?? '')}"></label>
    ${campoFecha(mov?.fecha ?? fechaInicial(mes))}
    ${mov ? `<button type="button" class="boton peligro" data-eliminar>Eliminar ${nombre}</button>` : ''}`,
  (v) => {
    exigir(v);
    guardarMovimiento({ ...(mov && { id: mov.id }), tipo, monto: v.monto, fecha: v.fecha, nota: v.nota.trim(), ...(opciones && { categoria: v.categoria }), ...(mov?.cuota && { cuota: mov.cuota }), ...(mov?.fijo && { fijo: mov.fijo }) });
    return 'Guardado';
  });
  if (!mov) form.elements.monto.focus();

  alEliminar(form, () => eliminarMovimiento(mov.id));
}

// Opciones rápidas: nombre, categoría y dibujo de línea (SVG de 24 x 24).
const COMUNES = [
  ['Arriendo', 'vivienda', '<path d="M4 11l8-7 8 7v9H4zM10 20v-5h4v5"/>'],
  ['Luz', 'servicios', '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>'],
  ['Agua', 'servicios', '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'],
  ['Gas', 'servicios', '<path d="M12 3c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2 1.5 2C11 9 10.5 6 12 3z"/>'],
  ['Internet', 'servicios', '<path d="M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0M10 17a3 3 0 0 1 4 0M12 20h.01"/>'],
  ['Celular', 'servicios', '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'],
  ['Tarjeta', 'deudas', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>'],
  ['Streaming', 'ocio', '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M10 9l5 2.5-5 2.5zM8 21h8"/>'],
  ['Carro', 'transporte', '<path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11M3 17v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4zM5 17v2M19 17v2M7 14h.01M17 14h.01"/>'],
];

export function hojaFijo({ mes, fijo }) {
  const form = abrir(fijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo', `
    ${fijo ? '' : `<div class="comunes">${COMUNES.map(([n, c, dibujo]) => `<button type="button" class="boton" data-comun="${c}"><svg viewBox="0 0 24 24" aria-hidden="true">${dibujo}</svg>${n}</button>`).join('')}</div>`}
    <label class="campo">¿Qué pagas?<input name="nombre" maxlength="40" autocomplete="off" placeholder="Ej.: Luz" value="${esc(fijo?.nombre ?? '')}"></label>
    ${campoMonto('Valor habitual', fijo?.monto)}
    <p class="suave chico">Si un mes cambia, como la luz o la tarjeta, lo ajustas al pagar.</p>
    <div class="dos">
      <label class="campo">Categoría<select name="categoria">${CATEGORIAS.map((c) => `<option value="${c.id}" ${c.id === (fijo?.categoria ?? 'servicios') ? 'selected' : ''}>${c.icono} ${c.nombre}</option>`).join('')}</select></label>
      <label class="campo">Día de pago<input name="dia" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="1 a 31" value="${fijo?.dia ?? ''}"></label></div>
    ${fijo ? '<button type="button" class="boton peligro" data-eliminar>Eliminar gasto fijo</button><p class="suave chico">Los pagos que ya hiciste se conservan en tu lista de gastos.</p>' : ''}`,
  (v) => {
    const nombre = v.nombre.trim();
    const dia = Number(v.dia);
    if (!nombre) throw new Error('Escribe qué pagas.');
    exigir(v, false);
    if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)) throw new Error('El día de pago debe estar entre 1 y 31.');
    guardarFijo({ ...(fijo && { id: fijo.id }), nombre, categoria: v.categoria, monto: v.monto, dia, desde: fijo?.desde ?? mes });
    return 'Gasto fijo guardado';
  });
  form.addEventListener('click', (e) => {
    const boton = e.target.closest('[data-comun]');
    if (!boton) return;
    form.elements.nombre.value = boton.textContent;
    form.elements.categoria.value = boton.dataset.comun;
    form.elements.monto.focus();
  });
  alEliminar(form, () => eliminarFijo(fijo.id));
}

export function hojaPagarFijo(mes, fijo) {
  const form = abrir(`Pagar ${esc(fijo.nombre)}`, `
    ${campoMonto('¿Cuánto pagaste?', fijo.monto)}
    <label class="casilla" hidden><input type="checkbox" name="actualizar"> Usar este valor los próximos meses</label>
    ${campoFecha(fechaInicial(mes))}`,
  (v) => {
    exigir(v);
    if (mesDe(v.fecha) !== mes) throw new Error(`La fecha debe ser de ${nombreMes(mes)}.`);
    pagarFijo(fijo, { monto: v.monto, fecha: v.fecha, actualizar: Boolean(v.actualizar) });
    return `${fijo.nombre}: pagado`;
  });
  form.querySelector('[type=submit]').textContent = 'Pagar';
  form.addEventListener('input', () => {
    const monto = leerMonto(form.elements.monto.value, decimales());
    form.querySelector('.casilla').hidden = !monto || monto === fijo.monto;
  });
}

export function hojaDefinirSalario(mes) {
  const { acordado } = resumenMes(datos, mes);
  const quincenal = datos.reparto.length === 2;
  const form = abrir('Salario mensual', `${campoMonto('Salario completo de un mes', acordado)}
    <fieldset><legend>¿Cómo te pagan?</legend><div class="dos">
      <label class="opcion"><input type="radio" name="forma" value="uno" ${quincenal ? '' : 'checked'}><b>100%</b>Un solo pago al mes</label>
      <label class="opcion"><input type="radio" name="forma" value="quincenal" ${quincenal ? 'checked' : ''}><b>Parcial</b>Cada 15 días</label></div></fieldset>
    <div data-quincenal ${quincenal ? '' : 'hidden'}><div class="tarjeta">
      <div class="rapidos">${[30, 50, 70].map((p) => `<button type="button" class="boton" data-primero="${p}">${p}% y ${100 - p}%</button>`).join('')}</div>
      <label class="campo">Porcentaje del primer pago<input name="primero" inputmode="numeric" maxlength="2" autocomplete="off" value="${quincenal ? datos.reparto[0] : 30}"></label>
      <p class="chico" data-reparto aria-live="polite"></p></div></div>
    <p class="suave chico">El monto aplica desde ${nombreMes(mes)}.</p>`,
  (v) => {
    exigir(v, false);
    const p = Number(v.primero);
    if (v.forma === 'quincenal' && !(Number.isInteger(p) && p >= 1 && p <= 99)) {
      throw new Error('El primer pago debe estar entre 1% y 99%.');
    }
    definirSalario(mes, v.monto, v.forma === 'quincenal' ? [p, 100 - p] : [100]);
    return 'Salario guardado';
  });

  const actualizar = () => {
    form.querySelector('[data-quincenal]').hidden = form.elements.forma.value !== 'quincenal';
    const p = Number(form.elements.primero.value);
    const monto = leerMonto(form.elements.monto.value, decimales());
    const parte = (n) => `${n}%${monto ? ` (${dinero((monto * n) / 100)})` : ''}`;
    form.querySelector('[data-reparto]').textContent = Number.isInteger(p) && p >= 1 && p <= 99
      ? `Primer pago: ${parte(p)}. Segundo pago: ${parte(100 - p)}.` : 'Escribe un número entre 1 y 99.';
  };
  form.addEventListener('input', actualizar);
  form.addEventListener('click', (e) => {
    const p = e.target.dataset?.primero;
    if (!p) return;
    form.elements.primero.value = p;
    form.querySelector('.error').textContent = '';
    actualizar();
  });
  actualizar();
  form.elements.monto.focus();
}

export function hojaPagoSalario(mes) {
  const r = resumenMes(datos, mes);
  const cuotas = cuotasMes(datos, mes, decimales());
  const faltan = cuotas.filter((c) => !c.pagada && c.monto > 0);
  const opciones = faltan.map((c) => ({
    id: `cuota${c.cuota}`, titulo: `${c.cuota === 1 ? 'Primer' : 'Segundo'} pago`, monto: c.monto, cuota: c.cuota,
    detalle: `${Math.round((c.monto / r.acordado) * 100)}% · ${dinero(c.monto)}`,
  }));
  // Con una sola cuota pendiente, "El resto" sería la misma opción repetida.
  if (faltan.length !== 1) {
    opciones.push({ id: 'todo', titulo: r.salarioRecibido ? 'El resto' : '100%', monto: r.salarioPendiente, detalle: dinero(r.salarioPendiente) });
  }
  opciones.push({ id: 'parcial', titulo: cuotas.length ? 'Otro monto' : 'Parcial', detalle: 'Solo una parte' });

  const form = abrir('Pago de salario', `
    <fieldset><legend>¿Cuánto te pagaron?</legend><div class="dos">${opciones.map((o, i) => `
      <label class="opcion"><input type="radio" name="modo" value="${o.id}" ${i ? '' : 'checked'}><b>${o.titulo}</b>${o.detalle}</label>`).join('')}</div></fieldset>
    <div data-parcial hidden><div class="tarjeta">
      ${campoMonto('Monto recibido')}
      <div class="rapidos">${[25, 50, 75].map((p) => `<button type="button" class="boton" data-porcentaje="${p}">${p}%</button>`).join('')}</div>
      <p class="suave chico" data-equivale aria-live="polite">Los porcentajes son sobre ${dinero(r.acordado)}.</p></div></div>
    ${campoFecha(fechaInicial(mes))}`,
  (v) => {
    const opcion = opciones.find((o) => o.id === v.modo);
    const monto = opcion.monto ?? v.monto;
    exigir({ ...v, monto });
    // Una cuota es de este mes: con fecha de otro mes quedaría contada donde no va.
    if (opcion.cuota && mesDe(v.fecha) !== mes) throw new Error(`La fecha debe ser de ${nombreMes(mes)}.`);
    guardarMovimiento({ tipo: 'salario', monto, fecha: v.fecha, nota: '', ...(opcion.cuota && { cuota: opcion.cuota }) });
    return 'Pago registrado';
  });

  const parcial = form.querySelector('[data-parcial]');
  const equivale = () => {
    const monto = leerMonto(form.elements.monto.value, decimales());
    form.querySelector('[data-equivale]').textContent = monto
      ? `Es el ${Math.round((monto / r.acordado) * 100)}% de tu salario de ${dinero(r.acordado)}.`
      : `Los porcentajes son sobre ${dinero(r.acordado)}.`;
  };
  form.addEventListener('input', () => {
    parcial.hidden = form.elements.modo.value !== 'parcial';
    equivale();
  });
  form.addEventListener('click', (e) => {
    const p = e.target.dataset?.porcentaje;
    if (!p) return;
    form.elements.monto.value = numero((r.acordado * p) / 100);
    form.querySelector('.error').textContent = '';
    equivale();
  });
}

export function hojaRestaurar(cantidad, restaurar) {
  abrir('Restaurar copia', `<p>La copia tiene ${cantidad} movimientos. Reemplazará los ${datos.movimientos.length} que hay ahora en este teléfono, y no se puede deshacer.</p>`,
    () => { restaurar(); return 'Copia restaurada'; })
    .querySelector('[type=submit]').textContent = 'Reemplazar';
}

