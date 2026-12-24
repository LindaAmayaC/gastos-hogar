// Lee el texto de una foto dentro del propio dispositivo. La imagen no se envía ni se guarda:
// solo se descargan el lector (Tesseract) y el español, la primera vez que se usa.
const CDN = 'https://cdn.jsdelivr.net/npm';

// Escala de grises, tamaño cómodo para el lector y letras oscuras sobre fondo claro.
async function preparar(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = Math.max(img.naturalWidth, img.naturalHeight);
    const escala = Math.min(2200 / lado, Math.max(1, 1000 / img.naturalWidth));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    const c = lienzo.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff';
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    c.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const imagen = c.getImageData(0, 0, lienzo.width, lienzo.height);
    const p = imagen.data;
    let suma = 0;
    for (let i = 0; i < p.length; i += 4) {
      p[i] = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
      suma += p[i];
    }
    const oscura = suma / (p.length / 4) < 110; // captura en modo oscuro
    for (let i = 0; i < p.length; i += 4) {
      const v = oscura ? 255 - p[i] : p[i];
      p[i] = v; p[i + 1] = v; p[i + 2] = v;
    }
    c.putImageData(imagen, 0, 0);
    return lienzo;
  } catch {
    throw new Error('No se pudo abrir la imagen. Prueba con otra foto o captura.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function leerImagen(archivo, alAvanzar = () => {}) {
  const lienzo = await preparar(archivo);
  let lector;
  try {
    const { default: tesseract } = await import(`${CDN}/tesseract.js@7.0.0/dist/tesseract.esm.min.js`);
    lector = await tesseract.createWorker('spa', 1, {
      workerPath: `${CDN}/tesseract.js@7.0.0/dist/worker.min.js`,
      corePath: `${CDN}/tesseract.js-core@7.0.0`,
      langPath: `${CDN}/@tesseract.js-data/spa@1.0.0/4.0.0_best_int`,
      logger: (m) => { if (m.status === 'recognizing text') alAvanzar(m.progress); },
      errorHandler: () => {},
    });
  } catch {
    throw new Error('No se pudo preparar el lector. Revisa tu conexión a internet e inténtalo de nuevo.');
  }
  try {
    await lector.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' });
    return (await lector.recognize(lienzo)).data.text;
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con otra o escribe los datos.');
  } finally {
    lector.terminate();
  }
}
