// Dibuja el icono (una casa con barras de estadística) sin dependencias. Uso: npm run iconos
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const FONDO = [91, 52, 214], CASA = [255, 255, 255], VERDE = [0, 184, 148], CORAL = [255, 107, 107], AMARILLO = [255, 201, 51];
const barras = [[0.345, 0.62, VERDE], [0.46, 0.53, CORAL], [0.575, 0.44, AMARILLO]];

function color(x, y) {
  for (const [bx, by, c] of barras) if (x >= bx && x <= bx + 0.08 && y >= by && y <= 0.7) return c;
  const techo = y >= 0.2 && y <= 0.46 && Math.abs(x - 0.5) <= (y - 0.2) * 1.23;
  const muro = y > 0.4 && y <= 0.78 && x >= 0.26 && x <= 0.74;
  return techo || muro ? CASA : FONDO;
}

function png(n) {
  const filas = Buffer.alloc(n * (n * 3 + 1));
  const S = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const suma = [0, 0, 0];
    for (let i = 0; i < S * S; i++) {
      const c = color((x + ((i % S) + 0.5) / S) / n, (y + (Math.floor(i / S) + 0.5) / S) / n);
      for (let k = 0; k < 3; k++) suma[k] += c[k];
    }
    for (let k = 0; k < 3; k++) filas[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(suma[k] / (S * S));
  }
  const bloque = (tipo, cuerpo) => {
    const t = Buffer.concat([Buffer.from(tipo), cuerpo]);
    const largo = Buffer.alloc(4), crc = Buffer.alloc(4);
    largo.writeUInt32BE(cuerpo.length);
    crc.writeUInt32BE(crc32(t));
    return Buffer.concat([largo, t, crc]);
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(n, 0); cab.writeUInt32BE(n, 4); cab[8] = 8; cab[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloque('IHDR', cab), bloque('IDAT', deflateSync(filas)), bloque('IEND', Buffer.alloc(0))]);
}

for (const n of [180, 192, 512]) writeFileSync(new URL(`../icons/icono-${n}.png`, import.meta.url), png(n));
