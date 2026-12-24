import { datos, MONEDAS } from './datos.js';

export const decimales = () => MONEDAS[datos.moneda].decimales;

export function dinero(n) {
  const d = decimales();
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: datos.moneda, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: d, maximumFractionDigits: d,
  }).format(n);
}

export const numero = (n) => new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: decimales(), maximumFractionDigits: decimales(),
}).format(n);

export const corto = (n) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

const fecha = (iso) => new Date(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00`);
export const nombreMes = (mes) => `${fecha(mes).toLocaleDateString('es-CO', { month: 'long' })} ${mes.slice(0, 4)}`;
export const mesCorto = (mes) => fecha(mes).toLocaleDateString('es-CO', { month: 'short' }).replace('.', '');
export const nombreDia = (iso) => fecha(iso).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

// Todo texto escrito por la persona pasa por aquí antes de entrar al HTML.
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
