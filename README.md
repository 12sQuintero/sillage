# Sillage

Explorador de perfumes con Angular 22.3.4, NestJS 12.7.4, MySQL 8.4 y Prisma ORM 7.10.1.

[Abrir Sillage en GitHub Pages](https://12squintero.github.io/sillage/) · [Ver la ficha de Sauvage](https://12squintero.github.io/sillage/#/perfume/sauvage)

**Data: [10ML Fragrance Index](https://10ml.com/perfume-api)** · [Condiciones](https://mcp.10ml.com/terms) · [OpenAPI](https://mcp.10ml.com/openapi.json)

## GitHub Pages

La versión pública funciona con una copia estática del catálogo de MySQL. Conserva los filtros, el buscador, las fichas, las imágenes y el modo sin conexión de la PWA. Los favoritos y apuntes se guardan en el navegador de cada visitante. El sitio usa enlaces `#/perfume/:id` para poder abrir las fichas directamente. La versión local sigue consultando Nest y usa `/perfume/:id`.

Para actualizar la web, inicia MySQL y asegúrate de tener los datos y las fotos locales al día. En un equipo nuevo sigue primero el apartado de arranque. Ejecuta `npm run build:pages` para generar solo la carpeta `dist/pages/browser` o `npm run deploy:pages` para compilar y publicar en la rama `gh-pages` de `origin`. El despliegue requiere permisos de escritura y una identidad de Git configurada. GitHub Pages sirve la raíz de esa rama. Subir cambios a `main` por sí solo no actualiza la web.

El exportador comparte con Nest los campos públicos y el cálculo de las fichas. Convierte a WebP las fotos referenciadas y deja fuera la configuración privada, las respuestas originales de 10ML y el resto de la caché. Para probar el despliegue con Playwright, define `PAGES_URL=https://12squintero.github.io/sillage/` en el entorno y ejecuta `npm run test:e2e`.

## Buscar por foto

Pulsa la cámara junto al buscador. Puedes hacer una foto con la cámara trasera o elegir una imagen de la galería. Para mejorar la comparación, fotografía un solo frasco de frente, con buena luz y el nombre visible. La cámara requiere HTTPS o localhost y permiso del navegador. La primera búsqueda descarga unos 31 MB de recursos. La PWA los guarda bajo demanda para reutilizarlos sin conexión mientras el navegador conserve la caché.

El análisis se realiza en el dispositivo. La aplicación no sube ni guarda la foto. Al capturar o cerrar el escáner se detiene el vídeo. La política de conexión de la página bloquea peticiones externas, incluidas las métricas de MediaPipe.

El escáner combina dos comparaciones para sugerir hasta tres fichas.

- [MediaPipe Image Embedder](https://ai.google.dev/edge/mediapipe/solutions/vision/image_embedder/web_js) y MobileNet V3 Small comparan la imagen completa y un recorte central con 5.987 fotos distintas. El índice contiene vectores de 1.024 valores cuantizados a 8 bits, uno por foto. Las variantes con la misma foto comparten el vector.
- [Tesseract.js](https://github.com/naptha/tesseract.js) lee texto de la etiqueta y da más peso a coincidencias del nombre y la marca. Se usa el modelo de caracteres latinos `eng`. Si falla un motor, se indica cuál ha quedado disponible.

Los porcentajes son puntuaciones de similitud. Una etiqueta borrosa, un fondo recargado o varias ediciones con el mismo frasco pueden producir resultados ambiguos.

Los comandos de desarrollo, compilación y publicación ejecutan `npm run scan:index`. Para la primera generación necesitas las fotos de `npm run db:setup`, conexión para descargar el [modelo de Google](https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite) y Chrome instalado. Playwright abre Chrome sin interfaz. También puedes definir `BROWSER_CHANNEL=msedge` para usar Edge. Los recursos se preparan en `.cache/scan` y se copian al compilar. El índice se regenera al cambiar los identificadores de foto. Si sustituyes una imagen con el mismo identificador, ejecuta `npm run scan:index -- --force` antes de compilar.

## Arranque en un equipo nuevo

Requisitos probados con Node 26.0.0, npm 12.2.2, Chrome y Docker Desktop con contenedores Linux. Desde la raíz del proyecto ejecuta

```sh
npm ci
npm run db:setup
npm run build
npm start
```

Abre [Sillage](http://localhost:3000). En la primera instalación, `db:setup` crea claves aleatorias en `.env`, arranca MySQL mediante [Compose](compose.yaml), espera a que responda, aplica la migración y ejecuta el seeder. Sin descarga previa, el seeder consulta 10ML y tarda varios minutos. La API pública utilizada admite consultas sin clave. El repositorio excluye las credenciales y la caché.

Si ya tienes inicializado el volumen `sillage_mysql_data`, conserva el archivo `.env` original. No generes otro para el mismo volumen. Si MySQL está detenido, basta con iniciar Docker y ejecutar `npm run db:up`. La interfaz y la API compiladas se sirven desde el mismo puerto con `npm start`.

## Conexión y desarrollo

- MySQL escucha solo en `127.0.0.1:3307`. Base y usuario de aplicación `sillage`. La contraseña está en `MYSQL_PASSWORD` dentro de `.env`. No lo compartas.
- `npm run db:studio` permite consultar las tablas con Prisma Studio.
- `npm run dev` levanta la API en 3000 y Angular en [localhost:4200](http://localhost:4200). Usa este modo con el puerto 3000 libre. El proxy envía `/api` a NestJS. El service worker se desactiva en desarrollo.
- Si ya dispones de MySQL, configura `DATABASE_URL` con el formato `mysql://usuario:clave@host:puerto/sillage`. Sobre una base ya creada, ejecuta `npm run db:migrate` y `npm run db:seed` en lugar de `db:setup`.

## Actualizar el catálogo

| Comando | Función |
| --- | --- |
| `npm run db:refresh` | Descarga la edición más reciente y la importa |
| `npm run db:download` | Descarga solo los datos y reanuda una descarga reciente interrumpida |
| `npm run db:download -- --restart` | Inicia la descarga desde la primera página |
| `npm run db:seed` | Importa el último catálogo completo y descarga las fotos que falten en la caché. Si falta el catálogo, lo descarga |
| `npm run db:images` | Descarga en la caché del servidor las fotos pendientes del índice local |
| `npm run db:ingredients` | Descarga solo las imágenes de notas que falten, una vez por identificador |
| `npm run db:migrate` | Aplica las migraciones pendientes |

[El descargador](scripts/download.mjs) consulta `GET https://mcp.10ml.com/api/v1/perfumes?limit=20&format=detailed&locale=es` y sigue el cursor devuelto hasta el final. Las consultas son secuenciales y llevan pausa y reintentos. Solo publica `.cache/10ml/catalog.json` cuando todos los identificadores son únicos y el número de registros coincide con el total anunciado. Si el catálogo cambia durante el recorrido, reinicia la descarga.

[El seeder](backend/seed.ts) valida y adapta los datos antes de la transacción. Crea nuevas marcas y perfumes, actualiza los registros modificados y conserva las fichas ausentes en futuras descargas. Verifica los identificadores importados antes de confirmar la transacción. El [modelo de Prisma](prisma/schema.prisma) relaciona cada perfume con su marca y conserva la respuesta de origen en `Perfume.original`, un campo JSON que no se envía al navegador.

En la primera carga se verificaron 6.018 identificadores externos en 301 páginas. Quince coinciden con ediciones de la [selección inicial](backend/catalog.ts), que mantienen sus textos e identificadores locales. Se conservaron también tres fichas de Chanel sin equivalente en esa descarga. El resultado fue de 6.021 perfumes y 231 marcas. Las futuras cifras dependen de la fuente.

Las notas más frecuentes se traducen con [un glosario local](backend/notes.ts). Las demás conservan la denominación de 10ML. La clasificación en familias se adapta a los filtros de Sillage. Se omiten los datos desconocidos y se identifican las fases sin información.

## Fotografías

El seeder consulta [el índice de fotos](backend/photos.json) por identificador de 10ML o, para las tres ediciones locales, por identificador de Sillage. Guarda la ruta en `Perfume.image`. Las 6.021 fichas de esta versión cuentan con fotos de producto. Algunas variantes comparten foto. La asociación por marca, nombre y variante es semiautomática y puede haber diferencias de edición.

El [registro de las 404 incorporaciones](docs/fotos-incorporadas.csv) incluye la página de referencia y la URL de cada imagen. Se consultaron, entre otros, [Ard Al Zaafaran](https://ardalzaafaranshop.com/collections/all), [Al Haramain](https://alharamainperfumes.co.uk/), [Ajmal](https://us.ajmal.com/), [Abdul Samad Al Qurashi](https://ae.abdulsamadalqurashi.com/en/dehn-oud-fillaria-perfume-80-ml/p1773785824), [Orientica](https://www.orientica.co.uk/) y [Swiss Arabian](https://swissarabian.com/). La ficha muestra el enlace «Fuente de la foto» cuando el índice contiene la página de origen.

Nest sirve las fotos desde `.cache/photos` bajo `/api/photos/`. El repositorio contiene las referencias y excluye la caché local. En una instalación nueva la descarga automática puede tardar varios minutos. La importación en MySQL se confirma antes de descargar las imágenes. Si falla un proveedor, ejecuta `npm run db:images` para reanudarla sin repetir la importación. Mientras falte un archivo, Nest redirige a la URL registrada. Angular usa una [ilustración](docs/imagenes.md) solo si la foto no está disponible, por ejemplo, sin conexión y sin la imagen guardada.

Las referencias numéricas se obtuvieron del [índice de LeDecanteur basado en Fragrantica](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes) y se adaptaron a los identificadores de Sillage. [Licencia del índice original y de su adaptación, CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Otras referencias proceden de [Khadlaj](https://khadlaj-perfumes.com), [Paris Corner](https://ae.pariscorner.com), [Lattafa](https://www.lattafa-usa.com), [The Oud Co.](https://theoudco.com) y [PerfumeOnline](https://perfumeonline.ca). Antes de publicar las fotografías, comprueba los permisos de cada proveedor.

Para corregir una asociación, cambia la entrada en `backend/photos.json` usando un nombre de archivo nuevo para evitar reutilizar la caché. Añade el host de la imagen a [la lista de orígenes permitidos](backend/photo-hosts.json) si hace falta y ejecuta `npm run db:seed`. Las descargas de 10ML conservan ese índice. Si aparecen perfumes nuevos sin correspondencia, el seeder avisa y las pruebas de cobertura señalan las fichas pendientes de foto.

## Páginas de perfume e ingredientes

Cada tarjeta enlaza a `/perfume/:id`. Puedes abrir [Sauvage en Angular](http://localhost:4200/perfume/sauvage) o [la versión de producción en Nest](http://localhost:3000/perfume/sauvage). El botón **Vista rápida** abre el diálogo con las notas, los apuntes y los favoritos. También permite ir a la ficha completa. En la pirámide olfativa puedes filtrar por fase o elegir una nota para descubrir otros perfumes del catálogo.

El detalle de Nest combina las notas y el campo `original` de MySQL con un [extracto de votos](backend/reviews.json) y un [índice de notas](backend/ingredients.json). Ambos se adaptaron a los identificadores y nombres locales desde [Fragrantica Perfumes de LeDecanteur](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes) bajo [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Son datos de referencia de esta edición. La actualización de 10ML no actualiza automáticamente los votos ni las equivalencias de nombres.

- **Intensidad**. Hay 5.398 perfumes con alguna puntuación de notas. La escala de 0 a 100 mide la prominencia percibida respecto a la nota más votada. Las cifras no son porcentajes de la fórmula. Una nota sin correspondencia se marca sin puntuación. Si faltan todos los valores se indica la presencia de cada nota en las tres fases.
- **Estación y horario**. Se muestra el porcentaje de votos de cada categoría con redondeo a enteros que suman 100. Cuando faltan votos se usan las etiquetas de 10ML con el mismo peso. Para el horario, si tampoco hay etiquetas diurnas o nocturnas, se agrupan los votos de otras fragancias de la misma familia de 10ML. Las estimaciones se identifican en la interfaz.
- **Clima**. Se calcula como orientación térmica con el valor de invierno, la media de primavera y otoño y el valor de verano. Se normalizan los tres valores a 100. No procede de mediciones meteorológicas.
- **Biblioteca de notas**. Las 2.546 denominaciones de esta versión apuntan a 772 recursos compartidos. Cada entrada del índice guarda el identificador de imagen de Fragrantica, el nombre de referencia y un indicador de imagen representativa. Un asterisco identifica aproximaciones, por ejemplo variedades o acordes abstractos. Algunas moléculas se representan con su estructura. Los archivos se guardan en `.cache/ingredients/` y se sirven desde `/api/ingredients/:id.jpg`. Tanto `npm run db:seed` como `npm run db:images` ejecutan [el descargador](scripts/ingredients.mjs).

## API de NestJS

| Petición | Resultado |
| --- | --- |
| [GET /api/perfumes](http://localhost:3000/api/perfumes) | Catálogo completo para la PWA |
| [GET /api/perfumes?q=dior%20jazmin&limit=20&offset=0](http://localhost:3000/api/perfumes?q=dior%20jazmin&limit=20&offset=0) | Busca todos los términos. La paginación es opcional, con límite de 1 a 500 y desplazamiento desde cero |
| [GET /api/perfumes/10ml-xerjoff-alexandria-ii-edp](http://localhost:3000/api/perfumes/10ml-xerjoff-alexandria-ii-edp) | Una ficha por su identificador de Sillage. Un identificador inexistente devuelve HTTP 404 |

## Animaciones y navegación

La navegación entre Explorar y Favoritos usa [`animate.enter` y `animate.leave` de Angular](https://angular.dev/guide/animations). Las tarjetas aparecen escalonadas al cargar y al ampliar la lista. Durante la escritura en el buscador los resultados se muestran sin esperar a la animación.

Al abrir y cerrar una ficha, la API View Transitions conecta la foto de la tarjeta y la del diálogo. Se usa una transición más sencilla cuando el navegador no ofrece esa API, la tarjeta desaparece o la imagen ya no está a la vista. Los diálogos nativos admiten Escape, el botón de cierre y el clic en el fondo. La preferencia de movimiento reducido del sistema desactiva los efectos y el desplazamiento suave.

El comportamiento se define en [app.ts](frontend/src/app.ts), las entradas y salidas en [app.html](frontend/src/app.html) y las curvas y duraciones en [styles.css](frontend/src/styles.css).

## PWA y pruebas

En producción, tras la primera carga completa desde localhost o HTTPS, el service worker conserva la interfaz, las fuentes y las ilustraciones. Guarda hasta 1.800 imágenes y 100 fichas consultadas durante 30 días. IndexedDB guarda el catálogo y permite buscar sin red. La PWA muestra 24 fichas por tanda. Los favoritos y los apuntes se guardan en localStorage por navegador y origen. Borrar los datos del sitio elimina estos datos personales.

Con MySQL iniciado y la importación terminada, ejecuta

```sh
npm test
npm run build
npm run test:e2e
```

Las seis pruebas de integración comprueban el catálogo, las referencias de imágenes, los porcentajes, las búsquedas, la paginación y las fichas. Las doce pruebas de navegador cubren también la navegación, las animaciones, el foco de teclado, el movimiento reducido y el uso sin conexión. Usan Chrome y un servidor temporal en el puerto 3167. Puedes seleccionar Edge definiendo `BROWSER_CHANNEL=msedge`.
