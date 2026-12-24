// Lógica pura: del texto leído en un recibo o captura saca monto, fecha, comercio y categoría.
// Lo que no encuentra queda sin definir; la persona siempre revisa antes de guardar.
import { fechaISO } from './calculos.js';

const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Comercios conocidos. El nombre se usa como nota.
const COMERCIOS = [
  ['mercado', 'Éxito|Carulla|Olímpica|Jumbo|Metro|D1|Ara|Makro|Alkosto|Surtimax|Euro|Colsubsidio|Cañaveral|La 14|PriceSmart|Walmart|Soriana|Oxxo'],
  ['restaurantes', "Rappi|DiDi Food|Uber Eats|McDonald's|El Corral|Frisby|KFC|Domino's|Subway|Crepes & Waffles|Juan Valdez|Starbucks|Tostao|Presto|Kokoriko|Burger King"],
  ['transporte', 'Uber|DiDi|Cabify|inDrive|Terpel|Texaco|Primax|Biomax|Esso|Mobil|TransMilenio|Avianca|LATAM|Wingo|Copetran'],
  ['salud', 'Farmatodo|Cruz Verde|La Rebaja|Drogas La Rebaja|Locatel|Audifarma|Colsanitas|Compensar|Sura|Sanitas'],
  ['servicios', 'Claro|Movistar|Tigo|ETB|WOM|Enel|Codensa|EPM|Vanti|Gases de Occidente|Acueducto|Emcali|Celsia|Afinia|Air-e'],
  ['ocio', 'Netflix|Spotify|Disney|HBO Max|YouTube|Cine Colombia|Cinemark|Cinépolis|Procinal|PlayStation|Nintendo|Steam|Smart Fit|Bodytech'],
  ['ropa', "Zara|H&M|Arturo Calle|Koaj|Studio F|Vélez|Bata|Adidas|Nike|Koaxs|Tennis|Offcorss|Pull & Bear|Bershka|Stradivarius|Shein"],
  ['vivienda', 'Homecenter|Sodimac|Easy|Ikea|Tugó|Jamar'],
  ['educacion', 'Platzi|Udemy|Coursera|Panamericana|ICETEX|Duolingo|Open English'],
  ['mascotas', 'Laika|Gabrica|Puppis|Agrocampo|Ceba'],
  ['otros', 'Falabella|Mercado Libre|Amazon|Temu|AliExpress|Miniso|Dollarcity'],
].flatMap(([categoria, nombres]) => nombres.split('|').map((nombre) => ({ categoria, nombre, busca: palabra(plano(nombre)) })))
  .sort((a, b) => b.nombre.length - a.nombre.length); // "Uber Eats" antes que "Uber"

const PALABRAS = [
  ['mascotas', 'veterinari\\w*|mascotas?|pet shop'],
  ['salud', 'drogueria|farmacia|clinica|hospital|eps|odontolog\\w*|medic[oa]s?|laboratorio|optica'],
  ['educacion', 'colegio|universidad|matricula|libreria|papeleria|jardin infantil|academia'],
  ['restaurantes', 'restaurante|cafeteria|cafe|pizzeria|pizza|hamburgues\\w*|asadero|comidas|parrilla|bar|heladeria|propina|mesero|mesa'],
  ['transporte', 'gasolina|corriente|combustible|estacion de servicio|eds|parqueadero|peaje|taxi|pasaje|taller|soat'],
  ['servicios', 'energia|acueducto|alcantarillado|kwh|internet|telefonia|servicios publicos|gas natural'],
  ['deudas', 'tarjeta de credito|pago tarjeta|pago credito|cuota credito|prestamo'],
  ['vivienda', 'arriendo|arrendamiento|administracion|conjunto residencial|ferreteria'],
  ['mercado', 'supermercado|mercado|minimercado|fruver|carniceria|panaderia|viveres|autoservicio|tienda'],
  ['ropa', 'boutique|calzado|zapatos|ropa|moda|jeans'],
  ['ocio', 'cine|boletas?|teatro|gimnasio|gym|concierto'],
].map(([categoria, expr]) => ({ categoria, busca: new RegExp(`(^|[^a-z0-9])(${expr})(?![a-z0-9])`) }));

function palabra(t) {
  return new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`);
}

// 45.900 | 45,900 | 1.234,50 | 1,234.50 | $ 5000
function aNumero(t) {
  const limpio = t.replace(/\s/g, '');
  const partes = limpio.split(/[.,]/);
  const cola = partes.length > 1 ? partes.at(-1) : '';
  const conDecimales = cola.length === 1 || cola.length === 2;
  return conDecimales ? Number(`${partes.slice(0, -1).join('')}.${cola}`) : Number(partes.join(''));
}

// El lector suele confundir "$" con "S".
const MONTO = /(?:([$S])\s*)?(?<![\d.,:/-])(\d{1,3}(?:[.,]\s?\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d:/%-]|[.,]\d)/g;
const montos = (linea) => [...linea.matchAll(MONTO)].map((m) => ({
  valor: aNumero(m[2]), claro: Boolean(m[1]) || /[.,]\s?\d{3}/.test(m[2]), signo: Boolean(m[1]),
})).filter((m) => m.valor > 0 && m.valor < 1e9);

const SI = [
  [6, /total\s*(a\s*)?pagar|valor\s*(total|pagad\w*|a pagar|de la (compra|transaccion|transferencia))|total\s*(pagado|compra|factura|general|venta)|importe total/],
  [5, /(^|[^a-z])total(?![a-z])/],
  [4, /pagaste|compraste|enviaste|transferiste|cuanto|monto|importe|valor|compra por|pago por|por valor de/],
];
const NO = /sub\s*-?\s*total|iva|impuesto|impoconsumo|inc\b|base|cambio|vuelto|vueltas|efectivo|recibido|entregado|descuento|ahorr|saldo|disponible|cupo|puntos|comision|costo de|gravamen|4x1000|articulos|items|unidades|minimo/;
const AJENO = /\bnit\b|telefono|\btel\b|celular|cufe|cude|resolucion|autoriza|referencia|\bref\b|aprobacion|factura (de venta )?(no|n|#)|\bno\.|cuenta|documento|codigo|direccion|calle|carrera|\bcra\b|\bcl\b|caja|terminal/;

function leerMontoTotal(lineas) {
  const candidatos = [];
  lineas.forEach(({ texto, simple }, i) => {
    const encontrados = montos(texto);
    if (!encontrados.length) return;
    // En las capturas el nombre del dato suele ir arriba y el valor debajo.
    const etiqueta = i && !montos(lineas[i - 1].texto).some((m) => m.claro) && !/[a-z]{4}/.test(simple) ? lineas[i - 1].simple : '';
    const contexto = `${etiqueta} ${simple}`;
    const peso = NO.test(contexto) ? -1 : SI.find(([, e]) => e.test(contexto))?.[0] ?? 0;
    for (const m of encontrados) {
      if (!m.claro && (peso < 4 || m.valor < 100) && !(peso >= 4 && m.valor % 1)) continue;
      if (AJENO.test(contexto) && !m.signo) continue;
      candidatos.push({ ...m, peso: peso + (m.signo ? 0.5 : 0) });
    }
  });
  candidatos.sort((a, b) => b.peso - a.peso || b.valor - a.valor);
  return candidatos[0]?.peso >= 0 ? candidatos[0].valor : undefined;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// Palabras completas: "1 mayonesa" no es el 1 de mayo.
const MES = '(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)(?:ro|rero|zo|il|o|io|sto|t|tiembre|iembre|ubre|viembre|ciembre)?(?![a-z])\\.?';

function leerFecha(lineas, hoy) {
  const [anioHoy] = hoy.split('-').map(Number);
  const armar = (a, m, d) => {
    const anio = a < 100 ? 2000 + a : a;
    const f = new Date(anio, m - 1, d);
    if (f.getMonth() !== m - 1 || f.getDate() !== d) return null;
    const iso = fechaISO(f);
    return iso <= hoy && anio >= anioHoy - 2 ? iso : null;
  };
  const numeroMes = (t) => (t === 'set' ? 9 : MESES.indexOf(t) + 1);
  // Sin año: la más reciente que ya pasó.
  const sinAnio = (m, d) => armar(anioHoy, m, d) ?? armar(anioHoy - 1, m, d);
  const FORMAS = [
    [/(?<!\d)(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/, (x) => armar(+x[1], +x[2], +x[3])],
    [/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})(?!\d)/, (x) => armar(+x[3], +x[2], +x[1]) ?? armar(+x[3], +x[1], +x[2])],
    [new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:de\\s+|[-/ ])?${MES}\\s*(?:de[l]?\\s+|[-/, ]\\s*)?(20\\d{2})`), (x) => armar(+x[3], numeroMes(x[2]), +x[1])],
    [new RegExp(`(?<![a-z])${MES}\\s+(\\d{1,2})\\s*(?:,|de)?\\s*(20\\d{2})`), (x) => armar(+x[3], numeroMes(x[1]), +x[2])],
    [new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:de\\s+)?${MES}(?![a-z])`), (x) => sinAnio(numeroMes(x[2]), +x[1])],
    [/(?<![a-z])hoy(?![a-z])/, () => hoy],
    [/(?<![a-z])ayer(?![a-z])/, () => { const [a, m, d] = hoy.split('-').map(Number); return fechaISO(new Date(a, m - 1, d - 1)); }],
  ];
  const utiles = lineas.filter(({ simple }) => !/venc|vence|limite|resolucion|autoriza|vigencia|desde|hasta|oportun/.test(simple))
    .sort((a, b) => /fecha/.test(b.simple) - /fecha/.test(a.simple));
  for (const { simple } of utiles) {
    for (const [forma, leer] of FORMAS) {
      const x = simple.match(forma);
      const fecha = x && leer(x);
      if (fecha) return fecha;
    }
  }
  return undefined;
}

const GENERICA = /pago|exitos|comprobante|factura|recibo|transaccion|transferencia|movimiento|detalle|fecha|hora|total|valor|monto|nit|regimen|bienvenid|gracias|cliente|caja|direccion|calle|carrera|telefono|www|http|@|compra|listo|enviaste|envio|realizad|aprobad|disponible|cuanto|referencia|volver|compartir|producto|cuenta|de donde/;
const titulo = (t) => t.toLowerCase().replace(/(^|[\s.&-])\p{L}/gu, (l) => l.toUpperCase());

function leerComercio(lineas) {
  for (const { simple } of lineas) {
    const texto = simple.replace(/con exito/g, '');
    const conocido = COMERCIOS.find((c) => c.busca.test(texto));
    if (conocido) return conocido;
  }
  const limpiar = (t = '') => titulo(t.replace(/[^\p{L}\p{N}&.' -]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40);
  const sirve = (t) => (t.match(/\p{L}/gu) ?? []).length >= 4;
  for (const [i, { texto, simple }] of lineas.entries()) {
    const x = simple.match(/^\W*(para|comercio|establecimiento|destinatario|lugar|beneficiario|negocio)\b\s*:?\s*/);
    if (x) {
      const nombre = [texto.slice(x[0].length), lineas[i + 1]?.texto].map(limpiar).find(sirve);
      if (nombre) return { nombre };
    }
  }
  // "Compraste $45.900 en TIENDA con tu tarjeta": el mensaje puede venir partido en varias líneas.
  const en = lineas.map((l) => l.texto).join(' ')
    .match(/(?:compraste|pagaste|compra|pago)\b.{0,30}?\d\s+(?:en|a)\s+(.{3,60}?)(?:\s+(?:con|desde|por|el \d)|[.,]|$)/i);
  if (en && sirve(en[1])) return { nombre: limpiar(en[1]) };
  const primera = lineas.slice(0, 5).find(({ texto, simple }) => sirve(texto) && !GENERICA.test(simple)
    && !/\d{3}/.test(texto) && !/^\D{0,2}\d{1,2}:\d{2}/.test(texto));
  return primera && { nombre: limpiar(primera.texto) };
}

export function interpretar(texto, { hoy = fechaISO(), decimales = 0 } = {}) {
  const lineas = texto.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ texto: t, simple: plano(t) }));
  const comercio = leerComercio(lineas);
  const porPalabra = (t) => PALABRAS.find((p) => p.busca.test(t))?.categoria;
  const monto = leerMontoTotal(lineas);
  const factor = 10 ** decimales;
  return {
    monto: monto && Math.round(monto * factor) / factor,
    fecha: leerFecha(lineas, hoy),
    nota: comercio?.nombre,
    categoria: comercio?.categoria ?? (porPalabra(plano(comercio?.nombre ?? '')) || porPalabra(lineas.map((l) => l.simple).join('\n'))),
  };
}
