// Formularios que suben desde abajo.
import { CATEGORIAS, cuotasMes, fechaISO, fuenteDe, FUENTES, leerMonto, mesDe, resumenMes } from './calculos.js';
import { datos, definirSalario, eliminarFijo, eliminarMovimiento, guardarFijo, guardarMovimiento, pagarFijo } from './datos.js';
import { crearCuenta, entrar, recuperar, salir } from './nube.js';
import { leerImagen } from './lector.js';
import { interpretar } from './recibo.js';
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
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = form.querySelector('[type=submit]');
    if (boton.disabled) return;
    const campos = Object.fromEntries(new FormData(form));
    const valores = { ...campos, monto: leerMonto(campos.monto ?? '', decimales()) };
    try {
      let mensaje = guardar(valores);
      if (mensaje instanceof Promise) {
        boton.disabled = true;
        mensaje = await mensaje;
        if (!form.isConnected || !hoja.open) return alGuardar(null, mensaje);
      }
      hoja.close();
      alGuardar(valores.fecha, mensaje);
    } catch (err) {
      error.textContent = err.name === 'QuotaExceededError' ? 'No hay espacio para guardar en este teléfono.' : err.message;
    } finally {
      boton.disabled = false;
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

async function llenarConFoto(form, entrada) {
  const [archivo] = entrada.files;
  entrada.value = '';
  if (!archivo) return;
  const aviso = form.querySelector('[data-lectura]');
  const campos = ['monto', 'categoria', 'nota', 'fecha'];
  const antes = campos.map((c) => form.elements[c].value);
  entrada.disabled = true;
  document.activeElement?.blur();
  aviso.textContent = '⏳ Preparando el lector. La primera vez tarda un poco más…';
  try {
    const texto = await leerImagen(archivo, (p) => { aviso.textContent = `⏳ Leyendo… ${Math.round(p * 100)}%`; });
    const leido = interpretar(texto, { decimales: decimales() });
    const encontrados = { monto: leido.monto && numero(leido.monto), categoria: leido.categoria ?? 'otros', nota: leido.nota, fecha: leido.fecha };
    // Lo que la persona escribió mientras se leía la foto no se toca.
    campos.forEach((c, i) => { if (encontrados[c] && form.elements[c].value === antes[i]) form.elements[c].value = encontrados[c]; });
    const faltan = [!leido.monto && 'el monto', !leido.fecha && 'la fecha', !leido.categoria && 'la categoría'].filter(Boolean);
    aviso.textContent = faltan.length
      ? `⚠️ No reconocí ${new Intl.ListFormat('es', { type: 'disjunction' }).format(faltan)}. Revisa todo antes de guardar.`
      : '✅ Revisa los datos y corrige lo que haga falta antes de guardar.';
  } catch (e) {
    aviso.textContent = `⚠️ ${e.message}`;
  } finally {
    entrada.disabled = false;
  }
}

export function hojaMovimiento({ tipo, mes, mov }) {
  const esGasto = tipo === 'gasto';
  const opciones = { gasto: CATEGORIAS, otro: FUENTES }[tipo];
  const elegida = tipo === 'otro' && mov ? fuenteDe(mov.categoria).id : mov?.categoria;
  const nombre = { gasto: 'gasto', salario: 'pago', otro: 'ingreso' }[tipo];
  const conFoto = esGasto && !mov;
  const form = abrir(`${mov ? 'Editar' : 'Nuevo'} ${nombre}`, `
    ${conFoto ? `<div class="foto"><label class="boton"><span aria-hidden="true">📷</span> Leer foto o captura<input type="file" accept="image/*" data-foto></label>
      <p class="suave chico" role="status" data-lectura></p></div>` : ''}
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
  if (conFoto) form.querySelector('[data-foto]').addEventListener('change', (e) => llenarConFoto(form, e.target));

  alEliminar(form, () => eliminarMovimiento(mov.id));
}

// Gastos fijos frecuentes: aparecen primero en Categoría y completan el nombre al elegirlos.
const FRECUENTES = [
  { nombre: 'Arriendo', categoria: 'vivienda', icono: '🏠' },
  { nombre: 'Luz', categoria: 'servicios', icono: '💡' },
  { nombre: 'Agua', categoria: 'servicios', icono: '💧' },
  { nombre: 'Gas', categoria: 'servicios', icono: '🔥' },
  { nombre: 'Internet', categoria: 'servicios', icono: '📶' },
  { nombre: 'Celular', categoria: 'servicios', icono: '📱' },
  { nombre: 'Tarjeta', categoria: 'deudas', icono: '💳' },
  { nombre: 'Streaming', categoria: 'ocio', icono: '📺' },
  { nombre: 'Carro', categoria: 'transporte', icono: '🚗' },
];
const frecuente = (nombre) => FRECUENTES.find((f) => f.nombre === nombre);

export function hojaFijo({ mes, fijo }) {
  const conocido = fijo && frecuente(fijo.nombre);
  const elegida = conocido?.categoria === fijo?.categoria ? conocido?.nombre : fijo?.categoria;
  const opcion = (valor, icono, nombre) => `<option value="${valor}" ${valor === elegida ? 'selected' : ''}>${icono} ${nombre}</option>`;
  const form = abrir(fijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo', `
    <div class="dos">
      <label class="campo">Categoría<select name="categoria">
        ${fijo ? '' : '<option value="">Elige una</option>'}
        <optgroup label="Frecuentes">${FRECUENTES.map((f) => opcion(f.nombre, f.icono, f.nombre)).join('')}</optgroup>
        <optgroup label="Generales">${CATEGORIAS.map((c) => opcion(c.id, c.icono, c.nombre)).join('')}</optgroup></select></label>
      <label class="campo">Día de pago<input name="dia" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="1 a 31" value="${fijo?.dia ?? ''}"></label></div>
    <label class="campo">¿Qué pagas?<input name="nombre" maxlength="40" autocomplete="off" placeholder="Ej.: Luz" value="${esc(fijo?.nombre ?? '')}"></label>
    ${campoMonto('Valor habitual', fijo?.monto)}
    <p class="suave chico">Si un mes cambia, como la luz o la tarjeta, lo ajustas al pagar.</p>
    ${fijo ? '<button type="button" class="boton peligro" data-eliminar>Eliminar gasto fijo</button><p class="suave chico">Los pagos que ya hiciste se conservan en tu lista de gastos.</p>' : ''}`,
  (v) => {
    const nombre = v.nombre.trim();
    const dia = Number(v.dia);
    if (!v.categoria) throw new Error('Elige una categoría.');
    if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)) throw new Error('El día de pago debe estar entre 1 y 31.');
    if (!nombre) throw new Error('Escribe qué pagas.');
    exigir(v, false);
    const categoria = frecuente(v.categoria)?.categoria ?? v.categoria;
    guardarFijo({ ...(fijo && { id: fijo.id }), nombre, categoria, monto: v.monto, dia, desde: fijo?.desde ?? mes });
    return 'Gasto fijo guardado';
  });
  form.elements.categoria.addEventListener('change', (e) => {
    // Solo reemplaza el nombre si está vacío o lo puso la app; nunca lo que escribió la persona.
    const nombre = form.elements.nombre;
    if (!nombre.value.trim() || frecuente(nombre.value)) nombre.value = frecuente(e.target.value)?.nombre ?? '';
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

const campoCorreo = '<label class="campo">Correo<input type="email" name="correo" autocomplete="username" autocapitalize="none" spellcheck="false"></label>';

export function hojaRegistro() {
  const form = abrir('Crear cuenta', `
    ${campoCorreo}
    <label class="campo">Contraseña (mínimo 8 caracteres)<input type="password" name="contrasena" autocomplete="new-password"></label>
    <p class="suave chico">Cada persona ve solo sus propios gastos. Lo que ya anotaste en este dispositivo se guarda en esta cuenta.</p>
    <button type="button" class="enlace" data-entrar>Ya tengo cuenta</button>`,
  async (v) => {
    if (!v.correo.trim()) throw new Error('Escribe tu correo.');
    if (v.contrasena.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    await crearCuenta(v.correo.trim(), v.contrasena);
    return 'Cuenta creada';
  });
  form.querySelector('[type=submit]').textContent = 'Crear';
  form.querySelector('[data-entrar]').addEventListener('click', () => { hoja.close(); hojaEntrar(); });
  form.elements.correo.focus();
}

export function hojaEntrar() {
  const form = abrir('Iniciar sesión', `
    ${campoCorreo}
    <label class="campo">Contraseña<input type="password" name="contrasena" autocomplete="current-password"></label>
    <p class="suave chico">Lo que ya anotaste en este dispositivo se guarda en esta cuenta.</p>
    <button type="button" class="enlace" data-olvido>Olvidé mi contraseña</button>
    <p class="chico" data-enviado role="status"></p>`,
  async (v) => {
    if (!v.correo.trim() || !v.contrasena) throw new Error('Escribe tu correo y tu contraseña.');
    await entrar(v.correo.trim(), v.contrasena);
    return 'Sesión iniciada';
  });
  form.querySelector('[type=submit]').textContent = 'Entrar';
  form.querySelector('[data-olvido]').addEventListener('click', async (e) => {
    const correo = form.elements.correo.value.trim();
    const error = form.querySelector('.error');
    error.textContent = correo ? '' : 'Escribe tu correo arriba y toca de nuevo.';
    if (!correo) return;
    e.target.disabled = true;
    try {
      await recuperar(correo);
      form.querySelector('[data-enviado]').textContent = 'Si ese correo tiene cuenta, te llegará un mensaje para cambiar la contraseña. Revisa también el correo no deseado.';
    } catch (err) {
      error.textContent = err.message;
    } finally {
      e.target.disabled = false;
    }
  });
  form.elements.correo.focus();
}

export function hojaSalir() {
  abrir('Cerrar sesión', '<p>Tus datos se quitarán de este dispositivo, pero seguirán en la nube. Cuando vuelvas a entrar, los verás de nuevo.</p>',
    async () => { await salir(); return 'Sesión cerrada'; })
    .querySelector('[type=submit]').textContent = 'Salir';
}

export function hojaRestaurar(cantidad, restaurar) {
  abrir('Restaurar copia', `<p>La copia tiene ${cantidad} movimientos. Reemplazará los ${datos.movimientos.length} que hay ahora en este teléfono, y no se puede deshacer.</p>`,
    () => { restaurar(); return 'Copia restaurada'; })
    .querySelector('[type=submit]').textContent = 'Reemplazar';
}

