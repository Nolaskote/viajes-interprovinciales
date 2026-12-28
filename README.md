# Busvas · piloto académico con salidas desde Riobamba

SPA informativa con JavaScript nativo, HTML, CSS y JSON. El producto no necesita compilación ni un servidor de aplicación. Un servidor HTTP sirve sus ficheros; `fetch` carga el catálogo. Las dependencias npm son de desarrollo y verificación.

Piloto: https://busvas-piloto-tfm.vercel.app/

Versión de cierre: etiqueta `tfm11-final-20261228`. El registro `docs/evidence/revision11/release.json` identifica el commit de software y las huellas de sus recursos. El despliegue anterior, de diciembre de 2026, se conserva identificado en `docs/evidence/vercel_deployment.json`; una prueba de usuarios o de Android se interpreta con la versión y fecha que figuran en su registro, sin atribuirla a modificaciones posteriores.

## Ejecutar desde un clon limpio

Entorno comprobado: Windows 11, compilación 26300; Node.js **24.22.3**, npm **11.6.2**, Python **3.12.14**. Instale Node.js y Python si no están disponibles en su terminal. Los comandos siguientes se ejecutan en PowerShell. El sitio puede servirse en otros sistemas, pero el registro de referencia corresponde a Windows.

```powershell
git clone --branch tfm11-final-20261228 --single-branch https://github.com/Nolaskote/viajes-interprovinciales.git
cd viajes-interprovinciales
python -m http.server 8767 --bind 127.0.0.1
```

Mantenga **esta primera terminal abierta**. Abra http://127.0.0.1:8767/ en el navegador. La consulta directa de referencia es http://127.0.0.1:8767/#consulta?origen=Riobamba&destino=Quito. Abrir `index.html` mediante `file://` no proporciona el contexto HTTP que necesitan las peticiones del catálogo.

## Instalar las herramientas de prueba

En una **segunda terminal**, entre en la misma carpeta del clon:

```powershell
npm ci
npx playwright install chromium
```

`package-lock.json` fija Playwright **1.62.1**, axe-core **4.14.1**, Lighthouse **13.7.0** y chrome-launcher **1.2.3**. `npm ci` reproduce ese árbol; no sustituya este paso por una actualización de dependencias para repetir los registros.

```powershell
npm test
npm run test:browser
npm run test:territory
npm run test:extended
npm run test:startup
npm run test:route-restore
npm run test:pwa-overlap
```

Las pruebas de navegador usan el Chromium descargado por Playwright por defecto. Para repetir con el Edge instalado (entorno de medición de referencia: **159.0.4402.78**):

```powershell
$env:BROWSER_CHANNEL="msedge"
npm run test:browser
npm run test:territory
npm run test:extended
```

Para una instalación de Edge en otra ruta puede usar `$env:BROWSER_EXECUTABLE="C:\ruta\msedge.exe"`. La variable prevalece sobre el canal. Ninguna prueba de interfaz exige Edge si se instaló Chromium; la reproducción de los informes comparativos publicados sí debe conservar el navegador y sus condiciones.

## Repetir Lighthouse móvil

Con el servidor de la primera terminal todavía activo:

```powershell
$env:CHROME_PATH="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
npm run audit:mobile
```

El script realiza tres cargas de Riobamba–Quito con perfiles nuevos y almacenamiento reiniciado, emulación móvil 390 × 844, latencia de 150 ms, caudal de 1638,4 Kbps y CPU ×4. Los HTML, JSON y el resumen se guardan en `tests/artifacts/lighthouse`. La herramienta informa su versión, navegador y hora UTC. No confunda esa instancia local con una medición del despliegue público.

Para probar un servidor con otro puerto:

```powershell
$env:BASE_URL="http://127.0.0.1:8771"
npm run test:browser
```

Para la comprobación pública, `BASE_URL` debe ser la URL del piloto y `npm run test:public` debe ejecutarse **después** de contrastar que ese despliegue corresponde a la versión indicada. Las pruebas de fallo, carga incompleta y sin conexión usan interceptación controlada en Playwright; no se fuerzan fallos en el servidor público.

## Decisiones y datos

- `js/core/route-domain.js`: normalización Unicode, alias, índice de trayectos, próximas salidas y procedencia.
- `js/features/pilot.js`: peticiones, estados de consulta, tarjetas, historial y recuperación de URL.
- `script.js`: vistas territoriales y composición de la interfaz base.
- `styles/features/pilot.css`: componentes, foco y punto de corte de 48 rem.
- `data/data.json`, `coop.json`, `provenance.json`: catálogo, operadores y fuentes/excepciones por salida.
- `vendor/fontawesome`: iconos locales reducidos de Font Awesome Free 6.4.2, con atribución de licencia. Su uso no requiere conexión a un CDN.

El arranque de la consulta evita publicidad y analítica externas. Estas se mantienen separadas de los horarios y requieren aceptación de cookies opcionales. Los nombres representativos y el símbolo genérico corresponden a una decisión de presentación, no a una anonimización completa: el detalle ofrece enlaces oficiales que permiten identificar al operador. No se afirma aval comercial.

La recopilación combinó consultas directas en terminal y fuentes oficiales digitales. Los horarios son referenciales y estáticos. Su recurrencia diaria permite calcular la siguiente ocurrencia, sin confirmar la operación real de un servicio. Los estados distinguen evidencia externa no adjunta, fuente antigua, coincidencia documental, hora no localizada y servicio marcado inactivo. Las horas marcadas inactivas no se proponen como próxima salida.

## Evidencias y alcance

`docs/evidence/revision11` conserva la comparación técnica antes/después, el catálogo depurado y el registro reproducible. Los resultados históricos de Android se mantienen con su fecha del 4 de diciembre y la revisión que realmente se probó. Los cuestionarios identificados, los nombres, las fichas individuales y las capturas de participantes no se publican en este repositorio.

Las comprobaciones automáticas de axe y Lighthouse cubren reglas y vistas concretas; no constituyen certificación global de accesibilidad. La evaluación académica utilizó 20 personas y cuatro actividades por persona en una versión observada en sus capturas. Las mejoras posteriores tienen verificación técnica propia y no se presentan como si esas personas las hubieran evaluado de nuevo.
