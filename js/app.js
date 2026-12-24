import { fechaISO, mesDe, moverMes, validarDatos } from './calculos.js';
import { avisarAlGuardar, cambiarMoneda, datos, MONEDAS, restaurar } from './datos.js';
import { conectar, hojaDefinirSalario, hojaEntrar, hojaFijo, hojaMovimiento, hojaPagarFijo, hojaPagoSalario, hojaRegistro, hojaRestaurar, hojaSalir } from './hojas.js';
import { estadoNube, iniciarNube, subir } from './nube.js';
import { aplicarApariencia, elegirModo, elegirPaleta } from './paletas.js';
import * as vistas from './vistas.js';

const $ = (s) => document.querySelector(s);
const estado = { vista: 'inicio', mes: mesDe(fechaISO()), filtro: 'todos', barra: null };

function pintar() {
  $('#vista').innerHTML = vistas[estado.vista](estado);
  document.querySelectorAll('.barra [data-vista]').forEach((b) => {
    if (b.dataset.vista === (estado.vista === 'fijos' ? 'inicio' : estado.vista)) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

let reloj;
function avisar(texto) {
  $('#aviso').textContent = texto;
  $('#aviso').classList.add('visible');
  clearTimeout(reloj);
  reloj = setTimeout(() => $('#aviso').classList.remove('visible'), 2200);
}

conectar({
  alGuardar(fecha, mensaje) {
    // Si se guardó en otro mes, ir allí para que el movimiento se vea.
    if (fecha) estado.mes = mesDe(fecha);
    pintar();
    avisar(mensaje);
  },
});

async function exportar() {
  const nombre = `gastos-hogar-copia-${fechaISO()}.json`;
  const archivo = new File([JSON.stringify(datos, null, 2)], nombre, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(archivo), download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

const acciones = {
  ir({ vista }) { estado.vista = vista; pintar(); scrollTo(0, 0); },
  mes({ pasos }) { estado.mes = moverMes(estado.mes, Number(pasos)); estado.barra = null; pintar(); },
  barra({ mes }) {
    estado.barra = mes;
    const tablaAbierta = $('details')?.open;
    pintar();
    $('details').open = tablaAbierta;
    $(`[data-accion="barra"][data-mes="${mes}"]`).focus({ preventScroll: true });
  },
  'nuevo-gasto': () => hojaMovimiento({ tipo: 'gasto', mes: estado.mes }),
  'nuevo-ingreso': () => hojaMovimiento({ tipo: 'otro', mes: estado.mes }),
  'definir-salario': () => hojaDefinirSalario(estado.mes),
  'registrar-salario': () => hojaPagoSalario(estado.mes),
  editar({ id }) {
    const mov = datos.movimientos.find((m) => m.id === id);
    hojaMovimiento({ tipo: mov.tipo, mes: estado.mes, mov });
  },
  'nuevo-fijo': () => hojaFijo({ mes: estado.mes }),
  'editar-fijo': ({ id }) => hojaFijo({ mes: estado.mes, fijo: datos.fijos.find((f) => f.id === id) }),
  'pagar-fijo': ({ id }) => hojaPagarFijo(estado.mes, datos.fijos.find((f) => f.id === id)),
  registrarse: () => hojaRegistro(),
  entrar: () => hojaEntrar(),
  salir: () => hojaSalir(),
  exportar,
  importar: () => $('#archivo').click(),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-accion]');
  if (el) acciones[el.dataset.accion](el.dataset);
});
document.addEventListener('keydown', (e) => {
  const barra = e.target.closest?.('[data-accion="barra"]');
  if (barra && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    acciones.barra(barra.dataset);
  }
});
document.addEventListener('change', async (e) => {
  if (e.target.name === 'paleta' || e.target.name === 'modo-color') {
    const elegir = e.target.name === 'paleta' ? elegirPaleta : elegirModo;
    try { elegir(e.target.value); } catch { avisar('No se pudo guardar el cambio'); pintar(); }
  }
  if (e.target.id === 'filtro') { estado.filtro = e.target.value; pintar(); }
  if (e.target.id === 'moneda') {
    try { cambiarMoneda(e.target.value); } catch { avisar('No se pudo guardar el cambio'); }
    pintar();
  }
  if (e.target.id === 'archivo' && e.target.files[0]) {
    const texto = await e.target.files[0].text();
    e.target.value = '';
    try {
      const copia = validarDatos(JSON.parse(texto), Object.keys(MONEDAS));
      hojaRestaurar(copia.movimientos.length, () => restaurar(texto));
    } catch (err) {
      avisar(err instanceof SyntaxError ? 'El archivo no es una copia de esta app' : err.message);
    }
  }
});

// El iPhone deja la app abierta varios días: al volver, pasar al mes nuevo si cambió.
let mesReal = mesDe(fechaISO());
document.addEventListener('visibilitychange', () => {
  const ahora = mesDe(fechaISO());
  if (document.hidden || ahora === mesReal) return;
  if (estado.mes === mesReal) estado.mes = ahora;
  mesReal = ahora;
  pintar();
});

aplicarApariencia();
pintar();
avisarAlGuardar(() => { subir(); });
iniciarNube({
  alCambiar: pintar,
  alEstado: () => { const el = $('#estado-nube'); if (el) el.textContent = estadoNube().texto; },
});
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').catch(() => {});
