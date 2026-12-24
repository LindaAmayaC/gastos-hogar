# Gastos del hogar

App web instalable (PWA) para registrar los gastos de la casa desde el iPhone. HTML, CSS y JavaScript, sin dependencias ni compilación.

## Qué hace

- Registro de gastos por categoría, con nota y fecha. Se pueden editar y eliminar.
- Salario pagado al 100 %, cada 15 días (30 % y 70 %, u otro reparto) o por partes: muestra qué porcentaje llegó y cuánto falta.
- Gastos fijos (arriendo, luz, tarjeta…) con valor habitual, día de pago y estado de cada mes.
- Ingresos adicionales por tipo (freelance, ventas, primas, regalos…).
- Resumen mensual: gasto por categoría, promedio diario y comparación de los últimos 6 meses.
- Funciona sin internet, con modo claro, oscuro o automático.
- 19 paletas de colores.
- Copia de seguridad en un archivo.

## Desarrollo

```
npm start   # http://localhost:5180 (usa Python)
npm test
```

| Archivo | Contenido |
| --- | --- |
| `js/calculos.js` | Reglas y sumas, sin pantalla. Aquí están las categorías y los tipos de ingreso |
| `js/datos.js` | Guardado en el teléfono (`localStorage`) y monedas |
| `js/vistas.js` | Pantallas |
| `js/hojas.js` | Formularios |
| `js/app.js` | Eventos y navegación |
| `js/paletas.js` | Lista de paletas y la elegida |
| `css/estilos.css` | Diseño |
| `css/paletas.css` | Colores de cada paleta, en claro y oscuro |

Si agregas un archivo, súmalo a la lista de `sw.js` para que funcione sin internet.

## Instalar en el iPhone

1. Publica la carpeta en un sitio con HTTPS (GitHub Pages, Netlify, Vercel).
2. Abre la dirección en Safari.
3. Toca Compartir y luego "Agregar a inicio".

Los datos quedan solo en ese teléfono y no se suben a ningún servidor. Empieza a registrar desde la app instalada, no desde Safari: cada una guarda sus datos por separado.
