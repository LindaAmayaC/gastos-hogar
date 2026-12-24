// Formularios que suben desde abajo.
import { CATEGORIAS, fechaISO, fuenteDe, FUENTES, leerMonto, mesDe, resumenMes } from './calculos.js';
import { datos, definirSalario, eliminarMovimiento, guardarMovimiento } from './datos.js';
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
    guardarMovimiento({ ...(mov && { id: mov.id }), tipo, monto: v.monto, fecha: v.fecha, nota: v.nota.trim(), ...(opciones && { categoria: v.categoria }) });
    return 'Guardado';
  });
  if (!mov) form.elements.monto.focus();

  form.querySelector('[data-eliminar]')?.addEventListener('click', (e) => {
    if (!e.target.dataset.seguro) {
      e.target.dataset.seguro = '1';
      e.target.textContent = 'Toca otra vez para eliminar';
      return;
    }
    eliminarMovimiento(mov.id);
    hoja.close();
    alGuardar(null, 'Eliminado');
  });
}

export function hojaDefinirSalario(mes) {
  const { acordado } = resumenMes(datos, mes);
  const form = abrir('Salario mensual', `${campoMonto('Salario completo de un mes', acordado)}
    <p class="suave chico">Escribe lo que te llega cuando te pagan el 100 %. Aplica desde ${nombreMes(mes)}.</p>`,
  (v) => {
    exigir(v, false);
    definirSalario(mes, v.monto);
    return 'Salario guardado';
  });
  form.elements.monto.focus();
}

export function hojaPagoSalario(mes) {
  const r = resumenMes(datos, mes);
  const yaHubo = r.salarioRecibido > 0;
  const form = abrir('Pago de salario', `
    <fieldset><legend>¿Cuánto te pagaron?</legend><div class="dos">
      <label class="opcion"><input type="radio" name="modo" value="todo" checked><b>${yaHubo ? 'El resto' : '100%'}</b>${dinero(r.salarioPendiente)}</label>
      <label class="opcion"><input type="radio" name="modo" value="parcial"><b>Parcial</b>Solo una parte</label></div></fieldset>
    <div data-parcial hidden><div class="tarjeta">
      ${campoMonto('Monto recibido')}
      <div class="rapidos">${[25, 50, 75].map((p) => `<button type="button" class="boton" data-porcentaje="${p}">${p}%</button>`).join('')}</div>
      <p class="suave chico" data-equivale aria-live="polite">Los porcentajes son sobre ${dinero(r.acordado)}.</p></div></div>
    ${campoFecha(fechaInicial(mes))}`,
  (v) => {
    const monto = v.modo === 'todo' ? r.salarioPendiente : v.monto;
    exigir({ ...v, monto });
    guardarMovimiento({ tipo: 'salario', monto, fecha: v.fecha, nota: '' });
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

