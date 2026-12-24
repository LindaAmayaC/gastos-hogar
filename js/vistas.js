import {
  adicionalesPorFuente, categoriaDe, cuotasMes, fechaISO, fijosMes, fuenteDe, gastosPorCategoria, historial, mesDe, moverMes, promedioDiario, resumenMes,
} from './calculos.js';
import { datos, MONEDAS } from './datos.js';
import { corto, decimales, dinero, esc, mesCorto, nombreDia, nombreMes } from './formato.js';
import { estadoNube } from './nube.js';
import { modoActual, MODOS, paletaActual, PALETAS } from './paletas.js';

const selectorMes = (mes) => `
  <header class="mes">
    <button class="flecha" data-accion="mes" data-pasos="-1" aria-label="Mes anterior">‹</button>
    <h1>${nombreMes(mes)}</h1>
    <button class="flecha" data-accion="mes" data-pasos="1" aria-label="Mes siguiente" ${mes >= mesDe(fechaISO()) ? 'disabled' : ''}>›</button>
  </header>`;

const pista = (porcentaje, color = 'var(--ingreso)') =>
  `<div class="pista" style="--c:${color}" aria-hidden="true"><span style="width:${porcentaje}%"></span></div>`;

function filaMovimiento(m) {
  const cat = m.tipo === 'otro' ? fuenteDe(m.categoria) : categoriaDe(m.categoria);
  const [icono, nombre, color] = {
    gasto: [cat.icono, cat.nombre, cat.color], salario: ['💼', m.cuota ? `Salario, ${m.cuota === 1 ? 'primer' : 'segundo'} pago` : 'Salario', '#00b894'], otro: [cat.icono, cat.id === 'otro' ? 'Ingreso adicional' : cat.nombre, cat.color],
  }[m.tipo];
  const entra = m.tipo !== 'gasto';
  return `
    <button class="mov" data-accion="editar" data-id="${esc(m.id)}">
      <span class="icono" style="--c:${color}" aria-hidden="true">${icono}</span>
      <span class="detalle"><span>${esc(m.nota) || nombre}</span>${m.nota ? `<span class="suave chico">${nombre}</span>` : ''}</span>
      <strong class="num ${entra ? 'entra' : ''}">${entra ? '+' : '−'}${dinero(m.monto)}</strong>
    </button>`;
}

function porDias(movs) {
  const dias = new Map();
  for (const m of movs) dias.set(m.fecha, [...(dias.get(m.fecha) ?? []), m]);
  return [...dias].map(([dia, lista]) =>
    `<p class="dia">${nombreDia(dia)}</p><div class="lista">${lista.map(filaMovimiento).join('')}</div>`).join('');
}

const delMes = (mes) => datos.movimientos
  .map((m, i) => [m, i])
  .filter(([m]) => mesDe(m.fecha) === mes)
  .sort(([a, i], [b, j]) => b.fecha.localeCompare(a.fecha) || j - i)
  .map(([m]) => m);

function tarjetaSalario(r, cuotas) {
  if (r.estadoSalario === 'sin-definir') {
    return `<section class="tarjeta"><h2>¿Cuánto es tu salario al mes?</h2>
      <p class="suave">Con ese dato la app sabe si te pagaron todo o solo una parte.</p>
      <button class="boton principal" data-accion="definir-salario">Definir salario</button></section>`;
  }
  const texto = {
    pendiente: `Aún no registras el pago de ${dinero(r.acordado)}.`,
    parcial: `Recibiste ${dinero(r.salarioRecibido)} de ${dinero(r.acordado)}. Faltan ${dinero(r.salarioPendiente)}.`,
    completo: `Recibiste ${dinero(r.salarioRecibido)}. Pago completo.`,
  }[r.estadoSalario];
  return `<section class="tarjeta">
    <div class="fila"><h2>Salario</h2><strong class="num">${r.porcentajeSalario}%</strong></div>
    ${pista(r.porcentajeSalario)}
    <p>${texto}</p>
    ${cuotas.filter((c) => c.pagada || r.estadoSalario !== 'completo').map((c) => `<div class="fila chico">
      <span>${c.pagada ? '✅' : '⏳'} ${c.cuota === 1 ? 'Primer' : 'Segundo'} pago (${Math.round((c.monto / r.acordado) * 100)}%)</span>
      <span class="num"><strong>${dinero(c.monto)}</strong> <span class="suave">${c.pagada ? 'recibido' : 'pendiente'}</span></span></div>`).join('')}
    ${r.estadoSalario === 'parcial' ? `<p class="suave chico">Cuando llegue el resto tendrás ${dinero(r.disponibleConPendiente)} disponibles.</p>` : ''}
    ${r.estadoSalario === 'completo' ? '' : '<button class="boton principal" data-accion="registrar-salario">Registrar pago</button>'}
  </section>`;
}

const ESTADOS = {
  pagado: '✅ Pagado', pendiente: '⏳ Pendiente', pronto: '🔔 Vence pronto', vencido: '⚠️ Vencido',
};

function filaFijo(f) {
  const cat = categoriaDe(f.categoria);
  return `<div class="fijo">
    <button class="mov" data-accion="editar-fijo" data-id="${esc(f.id)}">
      <span class="icono" style="--c:${cat.color}" aria-hidden="true">${cat.icono}</span>
      <span class="detalle"><span>${esc(f.nombre)}</span><span class="chico ${f.estado === 'vencido' ? 'vencido' : 'suave'}">${ESTADOS[f.estado]}${f.estado === 'pagado' ? '' : ` · día ${Number(f.vence.slice(8))}`}</span></span>
      <strong class="num">${dinero(f.valor)}</strong>
    </button>
    ${f.estado === 'pagado'
    ? `<button class="accion" data-accion="editar" data-id="${esc(f.pagoId)}" aria-label="Ver pago de ${esc(f.nombre)}">Ver</button>`
    : `<button class="accion pagar" data-accion="pagar-fijo" data-id="${esc(f.id)}" aria-label="Pagar ${esc(f.nombre)}">Pagar</button>`}</div>`;
}

const saldoTras = (r, f) => {
  const queda = r.disponible - f.pendiente;
  return queda < 0 ? `Te faltan ${dinero(-queda)} para cubrirlos.` : `Después de pagarlos te quedarán ${dinero(queda)}.`;
};

function tarjetaFijos(r, mes) {
  const f = fijosMes(datos, mes);
  if (!f.lista.length) {
    return `<section class="tarjeta"><h2>Gastos fijos</h2>
      <p class="suave">Arriendo, luz, internet, tarjeta: anótalos una vez y márcalos como pagados cada mes.</p>
      <button class="boton" data-accion="nuevo-fijo">Agregar gasto fijo</button></section>`;
  }
  const faltan = f.lista.filter((x) => x.estado !== 'pagado');
  return `<section class="tarjeta">
    <div class="fila"><h2>Gastos fijos</h2><span class="num">${f.pagados} de ${f.lista.length} pagados</span></div>
    ${pista((f.pagados / f.lista.length) * 100, 'var(--gasto)')}
    <p>${faltan.length ? `Faltan ${dinero(f.pendiente)}. ${saldoTras(r, f)}` : 'Todo pagado este mes 🎉'}</p>
    ${faltan.length ? `<div class="lista plana">${faltan.slice(0, 3).map(filaFijo).join('')}</div>` : ''}
    <button class="boton" data-accion="ir" data-vista="fijos">Ver todos</button></section>`;
}

export function fijos({ mes }) {
  const f = fijosMes(datos, mes);
  const r = resumenMes(datos, mes);
  const grupo = (titulo, lista) => (lista.length ? `<h2>${titulo}</h2><div class="lista">${lista.map(filaFijo).join('')}</div>` : '');
  return `${selectorMes(mes)}
    <section class="tarjeta"><h2>Gastos fijos</h2>
      <div class="pareja"><p><span class="suave chico">Por pagar</span><strong class="num">${dinero(f.pendiente)}</strong></p>
        <p><span class="suave chico">Pagado</span><strong class="num">${dinero(f.pagado)}</strong></p></div>
      ${f.pendiente ? `<p class="suave chico">${saldoTras(r, f)}</p>` : ''}</section>
    ${f.lista.length ? '' : '<p class="tarjeta vacio suave">Aún no hay gastos fijos en este mes.</p>'}
    ${grupo('Por pagar', f.lista.filter((x) => x.estado !== 'pagado'))}
    ${grupo('Pagados', f.lista.filter((x) => x.estado === 'pagado'))}
    <button class="boton principal" data-accion="nuevo-fijo">Agregar gasto fijo</button>`;
}

function tarjetaAdicionales(r) {
  return `<section class="tarjeta">
    <div class="fila"><h2>Ingresos adicionales</h2>${r.otros ? `<strong class="num">${dinero(r.otros)}</strong>` : ''}</div>
    <p class="suave">${r.otros ? 'Ya están sumados a lo que te queda este mes.' : 'Freelance, ventas, primas, regalos: lo que recibes aparte del salario.'}</p>
    <button class="boton" data-accion="nuevo-ingreso">Agregar ingreso</button></section>`;
}

const desglose = (lista) => lista.map((c) => `<div class="cat">
  <div class="fila"><span>${c.icono} ${c.nombre}</span><span class="num"><strong>${dinero(c.monto)}</strong> <span class="suave chico">${c.porcentaje < 1 ? '<1' : Math.round(c.porcentaje)}%</span></span></div>
  ${pista(c.porcentaje, c.color)}</div>`).join('');

export function inicio({ mes }) {
  const cuenta = estadoNube();
  const r = resumenMes(datos, mes);
  const recientes = delMes(mes).slice(0, 5);
  return `${cuenta.correo || cuenta.enlazada ? '' : bienvenida()}
    ${selectorMes(mes)}
    <section class="hero">
      <div><p class="suave">${r.disponible < 0 ? 'Gastaste de más' : 'Te queda este mes'}</p>
        <p class="saldo num">${dinero(Math.abs(r.disponible))}</p></div>
      <div class="pareja">
        <p><span class="suave chico">Recibido</span><strong class="num">${dinero(r.ingresos)}</strong></p>
        <p><span class="suave chico">Gastado</span><strong class="num">${dinero(r.gastado)}</strong></p>
      </div>
    </section>
    ${tarjetaSalario(r, cuotasMes(datos, mes, decimales()))}
    ${tarjetaFijos(r, mes)}
    ${tarjetaAdicionales(r)}
    <div class="fila"><h2>Últimos movimientos</h2>
      ${recientes.length ? '<button class="enlace" data-accion="ir" data-vista="movimientos">Ver todos</button>' : ''}</div>
    ${recientes.length ? `<div class="lista">${recientes.map(filaMovimiento).join('')}</div>`
    : '<p class="tarjeta vacio suave">Toca el botón + para anotar tu primer gasto del mes.</p>'}`;
}

export function movimientos({ mes, filtro }) {
  const lista = delMes(mes).filter((m) => filtro === 'todos' || (m.tipo === 'gasto') === (filtro === 'gastos'));
  const opcion = (v, t) => `<option value="${v}" ${filtro === v ? 'selected' : ''}>${t}</option>`;
  return `${selectorMes(mes)}
    <select class="ajuste" id="filtro" aria-label="Filtrar movimientos">
      ${opcion('todos', 'Todos los movimientos')}${opcion('gastos', 'Solo gastos')}${opcion('ingresos', 'Solo ingresos')}
    </select>
    ${lista.length ? porDias(lista) : '<p class="tarjeta vacio suave">No hay movimientos para mostrar en este mes.</p>'}
    <button class="boton" data-accion="nuevo-ingreso">Agregar ingreso adicional</button>`;
}

function graficaMeses(serie, elegido) {
  const W = 340, base = 158, alto = 134, izq = 40, paso = (W - izq) / serie.length;
  const max = Math.max(...serie.flatMap((s) => [s.ingresos, s.gastado]));
  const y = (n) => base - (n / max) * alto;
  const barra = (x, n, clase) => {
    if (!n) return '';
    const h = Math.max(2, base - y(n)), r = Math.min(4, h);
    return `<path class="${clase}" d="M${x} ${base}v${r - h}q0-${r} ${r}-${r}h${14 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
  };
  const rejilla = [0.5, 1].map((f) => `<line class="rejilla" x1="${izq}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}"/>
    <text x="${izq - 6}" y="${y(max * f) + 4}" text-anchor="end">${corto(max * f)}</text>`).join('');
  const grupos = serie.map((s, i) => {
    const x = izq + i * paso, c = x + paso / 2;
    return `<g class="grupo ${s.mes === elegido ? 'elegido' : ''}" role="button" tabindex="0" data-accion="barra" data-mes="${s.mes}"
        aria-label="${nombreMes(s.mes)}: ingresos ${dinero(s.ingresos)}, gastos ${dinero(s.gastado)}">
      <rect class="zona" x="${x + 2}" y="12" width="${paso - 4}" height="172" rx="8"/>
      ${barra(c - 15, s.ingresos, 'i')}${barra(c + 1, s.gastado, 'g')}
      <text x="${c}" y="176" text-anchor="middle">${mesCorto(s.mes)}</text></g>`;
  }).join('');
  return `<svg class="grafica" viewBox="0 0 ${W} 188" role="group" aria-label="Ingresos y gastos por mes">
    ${rejilla}${grupos}<line class="rejilla" x1="${izq}" x2="${W}" y1="${base}" y2="${base}"/></svg>`;
}

function comparacion(actual, anterior) {
  if (!anterior) return 'Sin gastos el mes anterior';
  const cambio = Math.round(((actual - anterior) / anterior) * 100);
  if (!cambio) return 'Igual que el mes anterior';
  return `${Math.abs(cambio)}% ${cambio > 0 ? 'más' : 'menos'} que el mes anterior`;
}

export function estadisticas({ mes, barra }) {
  const r = resumenMes(datos, mes);
  const cats = gastosPorCategoria(datos.movimientos, mes);
  const adicionales = adicionalesPorFuente(datos.movimientos, mes);
  const serie = historial(datos, mes);
  const elegido = serie.find((s) => s.mes === barra) ?? serie.at(-1);
  const hayDatos = serie.some((s) => s.ingresos || s.gastado);
  const ahorro = r.ingresos ? `${Math.round((r.disponible / r.ingresos) * 100)}%` : '—';
  return `${selectorMes(mes)}
    <section class="datos">
      <div class="tarjeta"><span class="suave chico">Gastado</span><strong class="num">${dinero(r.gastado)}</strong>
        <span class="suave chico">${comparacion(r.gastado, resumenMes(datos, moverMes(mes, -1)).gastado)}</span></div>
      <div class="tarjeta"><span class="suave chico">Promedio al día</span><strong class="num">${dinero(promedioDiario(r.gastado, mes))}</strong></div>
      <div class="tarjeta"><span class="suave chico">Sin gastar</span><strong class="num">${ahorro}</strong>
        <span class="suave chico">de lo que recibiste</span></div>
      <div class="tarjeta"><span class="suave chico">Salario recibido</span><strong class="num">${r.acordado ? `${r.porcentajeSalario}%` : '—'}</strong>
        <span class="suave chico">${r.acordado ? `de ${dinero(r.acordado)}` : 'Aún no lo defines'}</span></div>
    </section>
    <section class="tarjeta"><h2>En qué se fue el dinero</h2>
      ${cats.length ? desglose(cats) : '<p class="suave">Aún no hay gastos en este mes.</p>'}
    </section>
    ${adicionales.length ? `<section class="tarjeta"><div class="fila"><h2>Ingresos adicionales</h2><strong class="num">${dinero(r.otros)}</strong></div>
      ${desglose(adicionales)}</section>` : ''}
    <section class="tarjeta"><h2>Últimos 6 meses</h2>
      ${hayDatos ? `
      <div class="leyenda chico"><span><i class="i"></i>Ingresos</span><span><i class="g"></i>Gastos</span></div>
      ${graficaMeses(serie, elegido.mes)}
      <p class="chico" aria-live="polite"><strong>${nombreMes(elegido.mes)}:</strong> entraron ${dinero(elegido.ingresos)} y salieron ${dinero(elegido.gastado)}.</p>
      <details><summary>Ver en tabla</summary><table class="num"><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th></tr></thead><tbody>
        ${serie.map((s) => `<tr><td>${mesCorto(s.mes)} ${s.mes.slice(0, 4)}</td><td>${dinero(s.ingresos)}</td><td>${dinero(s.gastado)}</td></tr>`).join('')}
      </tbody></table></details>` : '<p class="suave">Cuando registres movimientos verás aquí la comparación.</p>'}
    </section>`;
}

const bienvenida = () => `<section class="hero bienvenida">
  <div><h2>Tus gastos, siempre contigo</h2>
    <p>Crea tu cuenta para guardarlos en la nube. Cada persona ve solo los suyos.</p></div>
  <div class="dos"><button class="boton lleno" data-accion="registrarse">Crear cuenta</button>
    <button class="boton borde" data-accion="entrar">Iniciar sesión</button></div></section>`;

const invitacion = () => `<section class="tarjeta"><h2>Crea tu cuenta</h2>
  <p class="suave">Tus gastos quedan guardados en la nube y los ves en cualquier dispositivo. Cada persona ve solo los suyos.</p>
  <div class="dos"><button class="boton principal" data-accion="registrarse">Crear cuenta</button>
    <button class="boton" data-accion="entrar">Iniciar sesión</button></div></section>`;

function tarjetaNube() {
  const n = estadoNube();
  if (!n.correo && !n.enlazada) return invitacion();
  return `<section class="tarjeta"><h2>Guardado en la nube</h2>
    ${n.correo ? `<p class="suave chico">${esc(n.correo)}</p>` : ''}
    <p id="estado-nube" role="status">${esc(n.texto)}</p>
    ${n.correo ? '<button class="boton" data-accion="salir">Cerrar sesión</button>' : '<button class="boton" data-accion="entrar">Iniciar sesión</button>'}</section>`;
}

export function ajustes({ mes }) {
  const { acordado } = resumenMes(datos, mes);
  return `<h1>Ajustes</h1>
    ${tarjetaNube()}
    <section class="tarjeta"><h2>Apariencia</h2>
      <fieldset><legend>Modo</legend><div class="paletas">${MODOS.map((m) => `
        <label class="opcion"><input type="radio" name="modo-color" value="${m.id}" ${m.id === modoActual() ? 'checked' : ''}>
          <b aria-hidden="true">${m.icono}</b>${m.nombre}</label>`).join('')}</div>
        <p class="suave chico">Automático usa el modo que tenga tu iPhone.</p></fieldset>
      <fieldset><legend>Paleta</legend><div class="paletas">${PALETAS.map((p) => `
        <label class="opcion"><input type="radio" name="paleta" value="${p.id}" ${p.id === paletaActual() ? 'checked' : ''}>
          <span class="muestra" aria-hidden="true">${p.muestra.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${p.nombre}</label>`).join('')}</div></fieldset>
    </section>
    <section class="tarjeta"><h2>Salario mensual</h2>
      <p>${acordado ? `${dinero(acordado)} en ${nombreMes(mes)}, ${datos.reparto.length === 2 ? `cada 15 días: ${datos.reparto[0]}% y ${datos.reparto[1]}%` : 'en un solo pago'}.` : 'Aún no lo defines.'}</p>
      <p class="suave chico">Si cambias el monto, aplica desde ese mes en adelante. Los meses anteriores quedan igual.</p>
      <button class="boton" data-accion="definir-salario">${acordado ? 'Cambiar salario' : 'Definir salario'}</button></section>
    <section class="tarjeta"><h2>Moneda</h2>
      <select class="ajuste" id="moneda" aria-label="Moneda">${Object.entries(MONEDAS).map(([c, m]) =>
    `<option value="${c}" ${c === datos.moneda ? 'selected' : ''}>${m.nombre} (${c})</option>`).join('')}</select>
      <p class="suave chico">Solo cambia el símbolo; no convierte los montos ya guardados.</p></section>
    <section class="tarjeta"><h2>Copia de seguridad</h2>
      <p class="suave chico">${estadoNube().enlazada ? 'Es un respaldo aparte de la nube, por si borras algo por error.' : 'Tus datos están solo en este teléfono.'} Guarda una copia de vez en cuando en Archivos o iCloud.</p>
      <button class="boton" data-accion="exportar">Guardar copia</button>
      <button class="boton" data-accion="importar">Restaurar copia</button></section>`;
}
