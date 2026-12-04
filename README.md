# Busvas: piloto de consulta desde Riobamba

SPA informativa de transporte interprovincial terrestre en Ecuador. Esta iteración del TFE conserva la exploración por 23 provincias continentales y prioriza el inventario de salidas desde Riobamba. Los horarios son referenciales: el viajero debe confirmarlos con el terminal o el canal oficial del operador.

## Ejecutar

Se sirve la raíz por HTTP; abrir index.html mediante file:// impide algunas solicitudes fetch.

```sh
python -m http.server 8767 --bind 127.0.0.1
```

Abrir http://127.0.0.1:8767. No hay compilación de producción. vercel.json configura la raíz estática; la existencia de ese archivo no implica que se haya realizado un despliegue.

## Arquitectura

- `js/core/route-domain.js`: normalización, índice de trayectos, búsqueda, próxima salida y resolución de procedencia. Funciones independientes del DOM.
- `js/features/pilot.js`: resultados, estados, procedencia por hora y contexto de URL mediante History API.
- `script.js`: exploración territorial, terminales, programación y contactos.
- `js/features/search.js`: diálogo de consulta e historial reciente.
- `styles/features/pilot.css`: estilos móviles de la nueva consulta, foco y controles.
- `data/data.json`, `data/coop.json`, `data/provenance.json`: programación, operadores y metadatos de origen.

JavaScript nativo mantiene el alojamiento estático y evita incorporar compilación a la base existente. React o Vue aportarían un modelo de componentes y estado más estructurado a costa de adaptar esa base y su cadena de construcción.

## Pruebas reproducibles

Node.js 22 o posterior. Instalar dependencias con `npm install`. Las pruebas de navegador utilizan Microsoft Edge mediante el canal `msedge`; instalar Edge o adaptar el canal de Playwright si se utiliza Chromium. Mantener el servidor anterior en otra terminal.

```sh
npm test
npm run test:browser
npm run test:territory
npm run test:extended
npm run audit:mobile
```

`BASE_URL` permite cambiar la instancia de las pruebas. `CHROME_PATH` permite indicar el ejecutable usado por Lighthouse. Los informes generados se guardan en `tests/artifacts/`. Las pruebas de recuperación inyectan respuestas HTTP 503, pérdida de conexión, retardo y un trayecto sin horas. La prueba de compartir utiliza el portapapeles; no automatiza el selector nativo del sistema.

## Datos y evidencias

`docs/evidence/salidas_piloto.csv` reúne las 265 horas programadas desde Riobamba. Cada fila conserva fuente, canal, fecha del contraste externo y resultado. Las 80 horas contrastadas con webs oficiales incluyen discrepancias y avisos de inactividad; ninguna se presenta como comprobación presencial del terminal. El catálogo `provenance.json` resuelve valores comunes y excepciones sin equiparar revisión interna y comprobación externa.

`docs/wireframes.html` y `docs/user-flow.svg` preceden a la implementación de la nueva iteración. `docs/evidence/territory_test_before.json` conserva el fallo de alcance de `provinciaObj`. Los informes de Lighthouse son mediciones móviles simuladas de laboratorio. No sustituyen la prueba con un Android real ni la evaluación con viajeros.

Tablero de requisitos: https://github.com/users/Nolaskote/projects/1. Las incidencias R01–R12 relacionan criterios, commits y pruebas. La evaluación final y el contraste completo en el terminal requieren sus propios registros. El repositorio no incluye nombres, contactos ni respuestas individuales de los participantes.
Sitio web de viajes interprovinciales, preparado para subir archivos y desplegar en Vercel.

## Contrato HTTP en Postman

La colección `tests/Busvas.postman_collection.json` contiene cuatro peticiones y ocho aserciones. Se puede importar en Postman o ejecutar con `npx newman run tests/Busvas.postman_collection.json`. El registro ejecutado está en `docs/evidence/postman_newman.json`.


## Piloto desplegado

URL: https://busvas-piloto-tfm.vercel.app/

El 4 de diciembre de 2026 se desplegó el código de `2f38377` mediante Vercel Drop. El paquete incluyó únicamente archivos estáticos de la aplicación, sin las dependencias de desarrollo, la tesis ni los datos de participantes. `docs/evidence/vercel_deployment.json` conserva la versión y la huella del ZIP. La publicación por carga directa todavía no está enlazada a un despliegue automático desde GitHub.

`npm run test:public` comprueba la publicación: respuestas HTTP, identidad de recursos con el código local, consulta Riobamba–Quito, variante Sto. Domingo–Riobamba, consulta sin resultados, recarga e historial. Se ejecuta con Edge de escritorio y viewport móvil; la prueba de Android real se registra por separado.


## Ajustes durante la prueba en Android

La observación de Chrome en un REDMI 15C con Android 16 permitió detectar que la invitación de instalación cubría los controles del aviso de cookies. La instalación ahora espera a la elección de cookies y sus controles flotantes se ocultan en la vista de consulta. El enlace y la recarga también cuentan con una protección para evitar que el formulario de bienvenida se abra al recuperar el contexto, incluso si el módulo de restauración llega más tarde.

Las pruebas `npm run test:pwa-overlap` y `npm run test:route-restore` conservan los casos de regresión. La primera inyecta el evento de disponibilidad de instalación y la segunda comprueba el enlace, la recarga y una inicialización con el restaurador retenido. Los informes anteriores y posteriores están en `docs/evidence/android_components`. La versión `20261204-android1` se publica en el mismo proyecto Vercel y supera las tres comprobaciones de la URL pública. Las capturas originales del teléfono y la recogida manual se conservan localmente en el material académico; no forman parte del repositorio público.


### Recorrido físico y distribución horizontal

El recorrido guiado del 4 de diciembre de 2026 se realizó en un REDMI 15C con Android 16 y Chrome 158.0.8127.107. El usuario ejecutó los gestos y se tomaron capturas de solo lectura por USB. Se comprobaron búsqueda, navegación territorial, Atrás, recarga, guardado, selector nativo de compartir y apertura del enlace en otra pestaña. La recarga sin red conservó contenido que ya estaba cargado. El resumen público distingue cada observación y sus condiciones en `docs/evidence/android_real_summary.json`.

La rotación mostró poco espacio útil en horizontal. Para alturas de hasta 500 CSS px en orientación horizontal, la cabecera y los paneles dejan de ser fijos y el anuncio se oculta. `tests/landscape.test.cjs` comprueba acceso al botón de procedencia, persistencia, ausencia de desbordamiento horizontal y recuperación de la barra móvil al volver a vertical. La invitación de instalación solo se muestra en Inicio. Las capturas físicas originales permanecen en la entrega académica local.


La actualización `20261204-android3`, con código `5de3fa7`, está publicada en la dirección estable del piloto. Supera las cuatro pruebas públicas de consulta, avisos de instalación, recuperación del contexto y distribución horizontal. El recibo de publicación conserva la huella del paquete y el historial de las publicaciones anteriores.
