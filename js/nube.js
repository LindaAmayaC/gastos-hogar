// Conexión con Firebase. La app funciona sin ella: todo se guarda primero en el teléfono (datos.js)
// y aquí se sube lo pendiente y se recibe lo que cambió en otros dispositivos.
import { datos, desenlazar, dueno, enlazada, marcarSubidos, pendientes, recibir } from './datos.js';
import { aplanar, leerDocumentos, prepararEscrituras } from './sincro.js';

// No es secreta: identifica el proyecto. Lo que protege los datos son las reglas de Firestore.
const CONFIG = {
  apiKey: 'AIzaSyC8nNOoxBgYwrE_QC5T-1M0YOc1TG8QPis',
  authDomain: 'gastos-hogar-f1b51.firebaseapp.com',
  projectId: 'gastos-hogar-f1b51',
  storageBucket: 'gastos-hogar-f1b51.firebasestorage.app',
  messagingSenderId: '329291745386',
  appId: '1:329291745386:web:2d9e2546a8de69c58b2213',
};
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';

let fb = null; // SDK cargado
let cargando = null;
let usuario = null;
let revisado = false; // ya se sabe si hay sesión o no
let fallo = '';
let dejarDeOir = [];
let subiendo = false;
let alCambiar = () => {};
let alEstado = () => {};

function cargarSDK() {
  cargando ??= (async () => {
    const [app, auth, fs] = await Promise.all(['app', 'auth', 'firestore'].map((m) => import(`${SDK}/firebase-${m}.js`)));
    const aplicacion = app.initializeApp(CONFIG);
    fb = { ...auth, ...fs, auth: auth.getAuth(aplicacion), db: fs.getFirestore(aplicacion) };
    fb.auth.languageCode = 'es';
    fb.onAuthStateChanged(fb.auth, (u) => {
      revisado = true;
      recibirSesion(u);
    });
  })().catch((e) => { cargando = null; throw e; });
  return cargando;
}

async function recibirSesion(u) {
  callar();
  usuario = u;
  fallo = '';
  if (u && enlazada() && dueno() !== u.uid) {
    // Este teléfono tenía los datos de otra persona: nunca se mezclan con los de quien entra.
    if (pendientes().length) {
      usuario = null;
      await fb.signOut(fb.auth);
      fallo = 'Hay cambios sin subir de otra cuenta. Entra primero con ella.';
      alCambiar();
      return;
    }
    desenlazar();
  }
  alCambiar();
  if (u) oir();
}

function callar() {
  dejarDeOir.forEach((f) => f());
  dejarDeOir = [];
}

function oir() {
  callar();
  fallo = '';
  const { uid } = usuario;
  let casa;
  let meses;
  const actualizar = () => {
    // Hasta tener las dos partes no se toca nada: con media respuesta parecería que falta información.
    if (casa === undefined || meses === undefined) return;
    try {
      if (recibir(leerDocumentos(casa, meses), casa === null && !Object.keys(meses).length, uid)) alCambiar();
      fallo = '';
    } catch (e) {
      fallo = `No se pudo leer la nube: ${e.message}`;
    }
    alEstado();
    subir();
  };
  const alFallar = (e) => {
    callar();
    fallo = e.code === 'permission-denied'
      ? 'Firebase rechazó el acceso a tus datos.' : 'No se pudo conectar con la nube.';
    alEstado();
  };
  // Sin conexión, Firestore responde "vacío" desde su memoria. Solo cuenta lo que confirma el servidor.
  const soloServidor = (guardar) => (s) => { if (!s.metadata.fromCache) { guardar(s); actualizar(); } };
  const opciones = { includeMetadataChanges: true };
  dejarDeOir = [
    fb.onSnapshot(fb.doc(fb.db, 'hogares', uid), opciones, soloServidor((s) => { casa = s.data() ?? null; }), alFallar),
    fb.onSnapshot(fb.collection(fb.db, 'hogares', uid, 'meses'), opciones, soloServidor((s) => {
      meses = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
    }), alFallar),
  ];
}

export async function subir() {
  if (subiendo || !usuario || dueno() !== usuario.uid) return;
  subiendo = true;
  try {
    while (usuario && pendientes().length) {
      const claves = pendientes();
      const enviado = aplanar(datos);
      const lote = fb.writeBatch(fb.db);
      const { uid } = usuario;
      for (const { mes, datos: campos, campos: rutas } of prepararEscrituras(claves, enviado, fb.deleteField())) {
        const ref = mes ? fb.doc(fb.db, 'hogares', uid, 'meses', mes) : fb.doc(fb.db, 'hogares', uid);
        lote.set(ref, campos, { mergeFields: rutas.map((r) => new fb.FieldPath(...r)) });
      }
      alEstado();
      await lote.commit(); // sin internet queda esperando hasta que vuelva
      marcarSubidos(claves, enviado);
      fallo = '';
    }
  } catch (e) {
    fallo = e.code === 'permission-denied'
      ? 'Firebase rechazó el cambio.' : 'No se pudieron subir los cambios.';
  } finally {
    subiendo = false;
    alEstado();
  }
}

export function iniciarNube(opciones) {
  ({ alCambiar, alEstado } = opciones);
  const despertar = () => {
    if (!enlazada() && !usuario) return;
    if (!fb) cargarSDK().catch(alEstado);
    else if (usuario && !dejarDeOir.length) oir();
    else subir();
  };
  despertar();
  addEventListener('online', () => { alEstado(); despertar(); });
  addEventListener('offline', () => alEstado());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) despertar(); });
}

const MENSAJES = {
  'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
  'auth/invalid-email': 'Escribe un correo válido.',
  'auth/user-disabled': 'Este usuario está desactivado en Firebase.',
  'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Toca "Ya tengo cuenta" abajo.',
  'auth/weak-password': 'La contraseña es muy fácil. Usa al menos 8 caracteres.',
  'auth/password-does-not-meet-requirements': 'La contraseña es muy fácil. Combina letras y números.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
  'auth/network-request-failed': 'No hay conexión a internet.',
};

async function pedir(accion) {
  try {
    await cargarSDK();
  } catch {
    throw new Error('No hay conexión a internet.');
  }
  try {
    return await accion();
  } catch (e) {
    throw new Error(MENSAJES[e.code] ?? 'No se pudo completar. Inténtalo de nuevo.');
  }
}

export const entrar = (correo, contrasena) => pedir(() => fb.signInWithEmailAndPassword(fb.auth, correo, contrasena));

export const recuperar = (correo) => pedir(async () => {
  try {
    await fb.sendPasswordResetEmail(fb.auth, correo);
  } catch (e) {
    if (e.code !== 'auth/user-not-found') throw e; // no revelar qué correos tienen cuenta
  }
});

export const crearCuenta = (correo, contrasena) => pedir(() => fb.createUserWithEmailAndPassword(fb.auth, correo, contrasena));

// Al salir, los datos se quitan de este dispositivo (siguen en la nube).
export async function salir() {
  if (!usuario) throw new Error('Inicia sesión primero.');
  if (enlazada() && pendientes().length) throw new Error('Hay cambios sin subir. Conéctate a internet y espera a que terminen.');
  const estabaEnlazada = enlazada();
  callar();
  await fb.signOut(fb.auth);
  if (estabaEnlazada) desenlazar();
}

export function estadoNube() {
  const faltan = enlazada() ? pendientes().length : 0;
  const cambios = `${faltan} ${faltan === 1 ? 'cambio' : 'cambios'} por subir`;
  let texto = '✅ Todo guardado en la nube';
  if (!usuario && !enlazada()) texto = '';
  else if (!navigator.onLine) texto = faltan ? `📴 Sin internet: ${cambios}` : '📴 Sin internet. Lo nuevo se subirá al volver la conexión';
  else if (!usuario && fallo) texto = `⚠️ ${fallo}`;
  else if (!usuario) texto = revisado ? '⚠️ Tu sesión se cerró. Entra de nuevo para sincronizar' : '⏳ Conectando…';
  else if (fallo) texto = `⚠️ ${fallo}`;
  else if (!enlazada()) texto = '⏳ Conectando…';
  else if (faltan) texto = `⏳ Subiendo: ${cambios}`;
  return { correo: usuario?.email ?? null, texto, enlazada: enlazada() };
}
