# Hotel Portal Norte 170 — sitio de reservas

Sitio público para huéspedes y panel de administración del Hotel Portal Norte 170 (Calle 174A # 47-24, Suba, Bogotá).
Todo corre en **Netlify**: páginas estáticas, API en **Netlify Functions** y datos y fotos en **Netlify Blobs**. No necesita base de datos externa ni servidor propio.

| Ruta | Para quién | Qué hace |
|---|---|---|
| `/` | Huéspedes | Habitaciones con fotos y precios, disponibilidad por fechas, solicitud de reserva, estado de «Mis solicitudes», contacto por WhatsApp |
| `/admin` | Administración (con contraseña) | Hoy, calendario de disponibilidad, motor de reservas, reservas, solicitudes del sitio, huéspedes (TRA/SIRE), habitaciones y fotos, ficha del alojamiento, respaldo JSON |

## Estructura

```
netlify.toml                 Configuración de publicación, funciones y cabeceras
package.json                 Dependencia @netlify/blobs
lib/seed.mjs                 Datos iniciales: ficha del hotel y las 10 habitaciones
lib/gcal.mjs                 Google Calendar (tiempo real) y enlace iCal privado
lib/ical.mjs                 Importación/exportación iCal con Booking.com y Airbnb
netlify/functions/api.mjs    API: /api/public, /api/requests, /api/photos, /api/login, /api/admin/*
netlify/functions/ical-sync.mjs  Tarea programada: lee los calendarios de los canales cada 15 min
lib/notify.mjs               Notificaciones por correo (Resend o Gmail)
lib/telegram.mjs             Bot de Telegram del administrador: gastos con foto, reservas y avisos
public/reserva.html          Página del huésped: confirmación + check-in en línea (TRA, selfie y documento)
public/assets/pdf.js         Generador de PDF propio, sin librerías externas
public/assets/promo.js       Portada rotativa y galería por categorías del sitio público
public/assets/promo/         Fotos promocionales optimizadas (fachada, acceso, pasillos, cocina, zona retro, seguridad, barrio)
public/assets/docs.js        Confirmación, ficha de reserva con registro hotelero y listado en PDF; WhatsApp
public/index.html            Sitio público
public/admin.html            Panel de administración
public/assets/               styles.css, common.js, guest.js, admin.js
```

## Despliegue (GitHub + Netlify)

1. **Sube el código a GitHub**
   ```bash
   cd portal-norte-170-web
   git init && git add . && git commit -m "Sitio de reservas Portal Norte 170"
   git branch -M main
   git remote add origin https://github.com/<tu-usuario>/hotel-portal-norte-170.git
   git push -u origin main
   ```
2. **Crea el sitio en Netlify:** *Add new site → Import an existing project → GitHub* y elige el repositorio. Netlify toma la configuración de `netlify.toml` (no hay comando de build; la carpeta publicada es `public`).
3. **Configura las variables de entorno** en *Site configuration → Environment variables*:
   | Variable | Valor |
   |---|---|
   | `ADMIN_PASSWORD` | La contraseña del panel. Usa una larga y única. |
   | `TOKEN_SECRET` | Una cadena aleatoria de 32+ caracteres. Genera una con `openssl rand -hex 32`. |
4. **Vuelve a desplegar** (*Deploys → Trigger deploy*) para que la función lea las variables.
5. Entra a `https://<tu-sitio>.netlify.app/admin` con la contraseña. En la primera carga se crean la ficha del hotel y las 10 habitaciones.
6. En el panel: escribe el **WhatsApp** del hotel en *Alojamiento → Editar ficha*, ajusta tarifas y sube las **fotos** de cada habitación.
7. Opcional: conecta tu dominio en *Domain management*.

Cada `git push` a `main` vuelve a publicar el sitio. Los datos viven en Netlify Blobs y no se pierden al desplegar.

## Desarrollo local

```bash
npm install
npx netlify-cli login
npx netlify-cli link        # enlaza la carpeta con el sitio de Netlify (necesario para Blobs)
npx netlify-cli dev         # http://localhost:8888
```
Crea un archivo `.env` (no se sube a Git) con `ADMIN_PASSWORD` y `TOKEN_SECRET` para probar el login.

## Cómo funciona

- **Disponibilidad:** el servidor la calcula a partir de las reservas activas. El sitio público solo recibe fechas ocupadas por habitación, nunca nombres ni datos de huéspedes.
- **Sin sobreventa:** la API rechaza reservas o solicitudes que se crucen con otra reserva activa de la misma habitación (salida y entrada el mismo día sí se permiten).
- **Solicitudes:** el huésped envía nombre, documento, teléfono y autorización de datos (Ley 1581 de 2012). Recibe un código y puede consultar el estado desde el mismo navegador con su teléfono. En el panel, *Solicitudes → Crear reserva* la convierte en reserva con el canal «Sitio web».
- **Seguridad:** el panel usa una sola contraseña (`ADMIN_PASSWORD`) y un token firmado con `TOKEN_SECRET` que vence a los 7 días. Para cerrar todas las sesiones abiertas, cambia `TOKEN_SECRET` y vuelve a desplegar. El formulario público tiene un campo trampa contra bots.
- **Fotos:** se reducen a 1800 px en el navegador antes de subirse (máx. 5 MB, JPG/PNG/WebP) y se sirven desde `/api/photos/<id>` con caché larga.

## Identidad visual

Logo 2026: hongo-casa 3D (sombrero rojo, puerta de madera) con «HOTEL Portal Norte 170 · Coliving · Bogotá» en marino. Diseño web inspirado en un portal de viajes moderno: menú sobre la portada, franja de beneficios, buscador en tarjeta, tarjetas de habitaciones, bloque «Sobre el hotel», servicios sobre fondo oscuro, llamado final y pie azul marino con tira de fotos.

| Archivo (`public/assets/`) | Uso |
|---|---|
| `logo-web-white.png` | Logo horizontal para fondos oscuros (menú del sitio, pie, página del huésped) |
| `logo-web.png` | Logo horizontal para fondos claros |
| `logo-full.png`, `logo-full-white.png` | Logo completo vertical (claro y para fondos oscuros, como el ingreso al panel) |
| `logo-mark.png`, `logo-badge.png` | Solo el hongo (encabezado del panel, marca de agua, PDF) |
| `favicon-32.png`, `favicon-64.png`, `apple-touch-icon.png`, `icon-512.png` | Íconos del navegador y del celular |
| `og-image.jpg` | Imagen al compartir el enlace (portada de Bogotá + logo) |
| `promo/hero-bogota.jpg`, `promo/hero-bogota-m.jpg` | Ilustración de la portada (versión liviana para celular). La portada es un carrusel: la ilustración (8 s, encuadrada para mostrar el bus de TransMilenio) y luego las fotos del hotel (5,5 s cada una) |

El precio «Desde … / noche» de la portada se cambia en **Alojamiento → Editar ficha → Precio «desde»** (por defecto $90.000). El logo va sin círculo: el hongo es transparente.

Las fotos promocionales llevan el sello del hotel (hongo + «PORTAL NORTE 170» en marino y «HOTEL · COLIVING · BOGOTÁ» en rojo). Las fotos que subas en el panel reciben ese mismo sello.

Paleta (variables en `public/assets/styles.css` y en `index.html`):

| Color | Hex | Uso |
|---|---|---|
| Azul marino | `#0A1F44` / `#06142E` | Portada, servicios, pie, encabezados de PDF y correos, textos |
| Azul | `#1E74F0` / `#155BC4` | Botones en píldora, enlaces, pestaña activa |
| Celeste | `#5CC4FF` | Degradado del título y detalles sobre fondo oscuro |
| Rojo hongo | `#E3261C` | Acentos: «170», ubicación, líneas de PDF, sello de fotos |
| Fondo claro | `#F4F7FC` | Secciones claras |

Tipografía: Poppins (títulos), Inter (texto) y Playfair Display (títulos destacados del sitio).

## Plano de habitaciones (para atender llamadas)

Pestaña **Plano** del panel. Muestra las habitaciones por piso, a lado y lado del pasillo, con colores según las fechas y personas que elijas:

- Verde: libre. Verde punteado: libre pero no caben. Marino: ocupada (con el nombre del huésped y sus fechas). Amarillo: reserva pendiente. Rayado: mantenimiento.
- Botones rápidos «Esta noche», «Mañana», «Fin de semana» y «7 noches», y una frase lista para decir por teléfono («Sí hay 4 habitaciones… desde $…»). Si no hay cupo, propone la siguiente fecha libre.
- Etiquetas «Llega hoy» / «Sale hoy», y una franja con las próximas 14 noches de cada habitación.
- Toca una habitación para ver el huésped, su teléfono y WhatsApp, las próximas reservas y reservar esas fechas en un clic.
- «Buscar huésped» resalta la habitación de una persona por nombre, teléfono o código.

La ubicación de las habitaciones es esquemática: se agrupan por el campo **Piso** de cada habitación (o el primer dígito del número).

## Avisos por WhatsApp

Te llega un WhatsApp cada vez que alguien envía una **solicitud de reserva**, escribe por el **formulario de contacto** («Escríbenos», al final del sitio) o sube un **comprobante de pago**. El mensaje trae los datos y un enlace para responderle al cliente por WhatsApp con un toque.

**Opción recomendada: Green-API (plan Developer gratis)**

Green-API envía los avisos desde un número de WhatsApp que vinculas escaneando un código QR, igual que WhatsApp Web. Ese número es el **remitente**, y los avisos llegan a tu celular (`WHATSAPP_PHONE`).

1. Elige el número remitente. Lo mejor es una **línea aparte**, por ejemplo una SIM prepago con WhatsApp en un celular viejo. No uses tu número principal: es un servicio no oficial y, aunque con pocos mensajes al día el riesgo es bajo, WhatsApp podría bloquear ese número.
2. Crea una cuenta en <https://green-api.com> → *Crear instancia* → plan **Developer** (gratis: hasta 3 chats, mensajes ilimitados).
3. En la instancia, abre el código QR. En el celular remitente, ve a WhatsApp → *Dispositivos vinculados* → *Vincular un dispositivo* y escanéalo. El estado debe quedar «authorized».
4. Copia de la instancia: **idInstance**, **apiTokenInstance** y **apiUrl** (por ejemplo `https://7103.api.greenapi.com`).
5. En Netlify agrega:
   - `GREENAPI_ID`: el idInstance.
   - `GREENAPI_TOKEN`: el apiTokenInstance.
   - `GREENAPI_URL`: el apiUrl.
   - `WHATSAPP_PHONE`: tu celular, donde quieres recibir los avisos, por ejemplo `3001234567`. Puedes poner hasta 3 separados por coma.
6. Haz *Trigger deploy* y, en el panel, pulsa **Alojamiento → Avisos por WhatsApp → Enviar WhatsApp de prueba**.

Mantén encendido de vez en cuando el celular remitente con WhatsApp abierto, para que la sesión vinculada no caduque.

**Opción oficial: WhatsApp Cloud API de Meta** (número verificado por Meta y sin riesgo de bloqueo; cobra por mensaje)

1. En <https://developers.facebook.com> crea una app de tipo *Empresa* y agrega el producto **WhatsApp**. Meta te da un número de prueba.
2. En *WhatsApp → Configuración de la API*, agrega tu celular como destinatario y verifícalo con el código que te llega.
3. En *Administrador de WhatsApp → Plantillas de mensajes* crea una plantilla con estos datos:
   - Categoría: **Utilidad**.
   - Nombre: `aviso_hotel`.
   - Idioma: **Español**.
   - Cuerpo: `Aviso del hotel: {{1}}`.

   Espera a que la aprueben; suele tardar minutos.
4. Crea un token permanente: *Configuración del negocio → Usuarios del sistema → Generar token*, con el permiso `whatsapp_business_messaging`.
5. En Netlify agrega:
   - `WHATSAPP_TOKEN`: el token.
   - `WHATSAPP_PHONE_ID`: el «Identificador del número de teléfono».
   - `WHATSAPP_PHONE`: tu celular.
   - Si usaste otro nombre o idioma de plantilla: `WHATSAPP_TEMPLATE` y `WHATSAPP_TEMPLATE_LANG`.
6. Vuelve a desplegar y prueba desde el panel.

Con el número de prueba de Meta solo puedes enviar a los números que verificaste. Para usarlo en producción registra un número propio y un medio de pago en Meta. Cada aviso es una plantilla de utilidad y se cobra por mensaje; consulta la tarifa vigente para Colombia en <https://developers.facebook.com/docs/whatsapp/pricing>.

**Otras opciones:** CallMeBot (`CALLMEBOT_APIKEY`) o Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`), si alguna vez las prefieres. Si hay varias configuradas, el orden de preferencia es Green-API, Meta, CallMeBot y Twilio.

Si WhatsApp falla, la solicitud o el mensaje se guardan igual; el correo de aviso también sale. La tarjeta muestra el último envío y su resultado, y tiene la opción de pausar los avisos.

### Horario de atención

Por defecto es de **8:00 a. m. a 6:00 p. m.** (hora de Colombia) y se cambia en **Alojamiento → Avisos por WhatsApp**. Si alguien envía una solicitud de reserva o un mensaje de contacto fuera de ese horario:

- el sitio le responde: *«Nuestro horario de atención es de 8:00 a. m. a 6:00 p. m. (hora de Colombia). Como escribiste fuera de ese horario, te responderemos apenas abramos.»*;
- tu WhatsApp y tu correo lo marcan como «fuera del horario de atención», y en el panel aparece con la etiqueta «Fuera de horario».

El formulario «Escríbenos» muestra el horario y si en ese momento están atendiendo.

### Mensajes de contacto

Están en la pestaña **Solicitudes**, debajo de las solicitudes de reserva. Desde cada uno puedes llamar, escribir por WhatsApp o por correo, marcarlo como atendido o eliminarlo.

## Bot de Telegram

Un bot privado para manejar el hotel desde el celular. Solo responde a las cuentas de Telegram que vincules desde el panel (hasta 5), cada una con un acceso:

- **Completo:** todo lo de abajo, incluido cancelar reservas y verificar o rechazar comprobantes de pago.
- **Recepción:** todo menos cancelar reservas y revisar comprobantes. No recibe los avisos de comprobantes.

Para agregar a alguien (por ejemplo, tu asistente): **Alojamiento → Bot de Telegram**, elige el acceso y pulsa **+ Agregar cuenta**. Sale un enlace de un solo uso que vence en 30 minutos; envíaselo (hay botón de WhatsApp) y que lo abra en su celular y pulse **Iniciar**. Desde la misma tarjeta se cambia el acceso de cada cuenta o se quita.

**Qué puedes hacer:**

- **Registrar gastos:** envía la foto del recibo. Si escribes en el pie de foto el valor y el concepto (`45000 aseo detergente y cloro`), el bot toma el valor y adivina la categoría; si falta algo, lo pregunta con botones (valor, categoría, concepto, forma de pago). Antes de guardar puedes cambiar la fecha, poner el proveedor o marcarlo como gasto fijo mensual. Queda en **Finanzas** con la foto del recibo, igual que si lo hubieras registrado en el panel. Sin foto: `/gasto` → «Sin foto».
- **Reservas:**
  - `/hoy`: llegadas, salidas, huéspedes en casa, habitaciones libres esta noche, solicitudes y comprobantes pendientes.
  - `/disponible 15/11 3` (llegada y noches), `/disponible 15/11 al 18/11` o solo `/disponible`: habitaciones libres con su tarifa. Toca una para reservarla.
  - `/reservar`: crea la reserva paso a paso (fechas, habitación, nombre, teléfono, personas, total, abono). Se crea como «Directo / WhatsApp», confirmada; registra o reutiliza la ficha del huésped por su teléfono, va a Google Calendar y te da el botón para enviarle la confirmación con el enlace de check-in por WhatsApp.
  - `/reservas`: próximas reservas. Desde cada una: confirmar, check-in, check-out, cancelar, registrar abono, verificar comprobantes y escribirle al huésped.
  - `/solicitudes`: solicitudes del sitio por atender, con **Crear reserva** y **Rechazar**. Si la habitación pedida ya se ocupó, el bot ofrece las que siguen libres.
- **Avisos** (con botones para actuar ahí mismo): solicitud de reserva nueva, mensaje de contacto, comprobante de pago (con la foto y los botones **Verificar** / **Rechazar**), y reservas nuevas, canceladas o cruzadas de Booking y Airbnb.

`/menu` muestra los botones principales y `/cancelar` abandona lo que estés haciendo. Las fechas se pueden escribir como `hoy`, `mañana`, `15/11`, `15 nov` o `2026-11-15`, y los valores como `45000`, `45.000`, `45k` o `45 mil`.

**Configuración (una sola vez):**

1. En Telegram, abre **@BotFather** → `/newbot`. Ponle un nombre (por ejemplo «Portal Norte 170 Admin») y un usuario que termine en `bot`. Copia el **token** que te entrega.
2. En Netlify agrega `TELEGRAM_BOT_TOKEN` con ese token y haz *Trigger deploy*. (`TOKEN_SECRET` ya debe existir: con ella se firma el webhook.)
3. En el panel publicado, ve a **Alojamiento → Bot de Telegram → Conectar bot**. Eso registra el webhook (`/api/telegram/webhook`) y los comandos, y muestra un **enlace de vinculación** que vence en 30 minutos.
4. Abre ese enlace en el celular y pulsa **Iniciar**. El bot confirma que quedó vinculado. Pulsa **Enviar prueba** para comprobar los avisos.

Notas:

- Telegram exige https: conecta el bot desde el sitio publicado, no desde `netlify dev`.
- Los avisos por Telegram se pausan desde la misma tarjeta, sin afectar WhatsApp ni el correo. Se envían además de esos canales, no en su lugar.
- Si cambias `TOKEN_SECRET`, pulsa **Reconectar** para que Telegram use la nueva firma.
- Si el token se filtra, revócalo en @BotFather (`/revoke`), pon el nuevo en Netlify, despliega y pulsa **Reconectar**.

## Reservas de grupo (varias habitaciones, un solo titular)

Botón **+ Reserva de grupo** (o la casilla «Varias habitaciones» en *Nueva reserva*):

- Se eligen las habitaciones tocándolas, o con **Todas las libres** para el hotel completo. Las ocupadas en esas fechas aparecen bloqueadas.
- Se crea una reserva por habitación, todas con el mismo titular y unidas por un código de grupo. Así el calendario, el plano, Booking/Airbnb y Finanzas siguen funcionando por habitación.
- Tarifa: vacía usa la tarifa de cada habitación. Si se escribe una tarifa, aplica a todas. Si se escribe un **total del grupo** (precio negociado), se reparte en proporción.
- El **abonado** y las **personas** se reparten entre las habitaciones, respetando la capacidad de cada una.
- En el detalle de cualquiera de ellas aparece el bloque **Reserva de grupo**: total, abonado y saldo del grupo, enlaces a cada habitación y **Cancelar todo el grupo**.
- Al editar una, la casilla «Aplicar … a las N habitaciones» cambia fechas, hora de llegada, titular, canal y estado en todo el grupo.
- Llega **un solo aviso** (correo y WhatsApp) con el resumen del grupo, no uno por habitación.

## Claude por voz (conector MCP)

`netlify/functions/mcp.mjs` es un servidor MCP en `/mcp/<token>`, para registrar gastos y abonos hablando con Claude.

1. En el panel, **Alojamiento → Claude por voz → Mostrar enlace del conector** y copiarlo.
2. En claude.ai (computador): **Configuración → Conectores → Agregar conector personalizado**. Ponerle un nombre («Portal Norte 170») y pegar el enlace.
3. En la app de Claude del celular, dictar: «Registra un gasto de 85 mil de aseo», «Abono de 150 mil de Ana Ruiz por Nequi», «¿Cómo va el hotel este mes?».

Herramientas: `registrar_gasto`, `listar_gastos`, `corregir_gasto`, `eliminar_gasto`, `buscar_reservas`, `registrar_abono`, `resumen_finanzas`. El enlace es secreto. «Generar uno nuevo» invalida el anterior (se guarda en Blobs, clave `mcp/token`).

## Pagos con comprobante

- **El huésped** entra a su enlace de reserva y, en «Pagos», ve los medios de pago del hotel (el campo «Medios de pago» de la ficha del alojamiento) y su saldo. Ahí sube la foto del comprobante con el valor, el medio, la fecha y la referencia. El pago queda **por verificar** y te llega un WhatsApp y un correo.
- **En el panel**, el detalle de la reserva muestra «Pagos y comprobantes» con la foto de cada pago. Al pulsar **Verificar** el valor se suma al abonado; **Rechazar** o **Quitar** lo descuentan si ya estaba sumado. El Tablero avisa cuántos comprobantes faltan por verificar.
- **En recepción** también puedes registrar un abono con su foto: «Registrar pago» → «📎 Foto del comprobante». Ese abono queda verificado.
- **En la ficha del huésped** aparece el **Historial de pagos** de todas sus estancias, con la foto de cada comprobante y el total verificado.

Las fotos de los comprobantes son privadas, como las de los documentos: solo se ven con sesión de administrador.

## Finanzas y contabilidad

Pestaña **Finanzas** del panel (y un resumen del mes en el **Tablero**).

- **Registrar gasto:** valor, fecha, categoría (servicios, aseo, alimentos, lavandería, arriendo, comisiones de canales… o cualquier categoría nueva que escribas), concepto, proveedor, forma de pago, nota y **foto del recibo** (cámara o galería). Las fotos de recibos son privadas. Marca «Gasto fijo mensual» en arriendo, servicios o internet y, cada mes, usa **Copiar gastos fijos del mes anterior**.
- **Indicadores** del mes o del año: ventas, egresos, utilidad y margen, lo cobrado y lo que falta por cobrar, ocupación, tarifa promedio por noche (ADR), RevPAR y punto de equilibrio (noches necesarias para cubrir los gastos).
- **Veredicto de rentabilidad** en lenguaje claro para los socios.
- **Gráficas:** ventas y egresos por mes, utilidad mensual, ventas por habitación, egresos por categoría y ventas por canal.
- **Estado de resultados** mes a mes, **Exportar (Excel)** en CSV e **Imprimir informe** (o guardarlo en PDF desde la ventana de impresión).

Cómo se calcula: las **ventas** se reparten por noche en el mes en que se ocupa la habitación (una reserva del 30 de octubre al 2 de noviembre suma 2 noches a octubre y 1 a noviembre); las reservas canceladas no cuentan. Lo **cobrado** usa la fecha de cada pago verificado; los abonos sin fecha cuentan en el mes de llegada. Los **egresos** usan la fecha del gasto.

## Google Calendar

Cada reserva se refleja en el calendario **cbernal@gesoltec.co**: se crea o actualiza al guardarla y se borra al cancelarla o eliminarla. El evento va del check-in (15:00) al check-out (11:00) y lleva el nombre del huésped, su teléfono, la habitación, el canal, el estado y el saldo. Hay dos formas de conectarlo. Puedes usar las dos a la vez.

### A) Sincronización en tiempo real (recomendada)

**Opción 1: cuenta de servicio**

1. En <https://console.cloud.google.com> crea un proyecto, por ejemplo «portal-norte-170».
2. Ve a *APIs y servicios → Biblioteca* y habilita **Google Calendar API**.
3. Ve a *IAM → Cuentas de servicio → Crear cuenta de servicio*. Ponle un nombre, por ejemplo «reservas»; no necesita roles.
4. Entra a la cuenta creada y ve a *Claves → Agregar clave → JSON*. Se descarga un archivo con `client_email` y `private_key`.
5. Abre Google Calendar con cbernal@gesoltec.co. En *Configuración → (tu calendario) → Compartir con personas específicas*, agrega el `client_email` con el permiso **«Hacer cambios en eventos»**.
6. En Netlify ve a *Site configuration → Environment variables* y agrega:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`: el `client_email`.
   - `GOOGLE_PRIVATE_KEY`: la `private_key` completa, incluidas las líneas `-----BEGIN/END PRIVATE KEY-----`. Puedes dejar los `\n` tal como vienen.
   - `GOOGLE_CALENDAR_ID` (opcional): por defecto es cbernal@gesoltec.co.
7. Haz *Deploys → Trigger deploy*. Luego, en el panel, ve a **Alojamiento → Google Calendar** y pulsa **Sincronizar todas las reservas** para pasar las reservas que ya existen.

**Opción 2 (recomendada): botón «Conectar con Google»**

1. Entra a <https://console.cloud.google.com> con cbernal@gesoltec.co. Crea un proyecto, por ejemplo «portal-norte-170».
2. Habilita **Google Calendar API**, y también **Gmail API** si quieres que los correos de aviso salgan desde tu Gmail.
3. Configura la pantalla de consentimiento OAuth:
   - Nombre: «Reservas Portal Norte 170».
   - Público: **Interno**.
4. Ve a *Clientes → Crear cliente*:
   - Tipo: **Aplicación web**.
   - En *URIs de redireccionamiento autorizados*, pega el que muestra el panel en **Alojamiento → Google Calendar**: `https://TU-SITIO.netlify.app/api/oauth/google`.
5. Copia el **ID de cliente** y el **Secreto**. En Netlify agrega `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`, y haz *Trigger deploy*.
6. En el panel, pulsa **Conectar con Google**, entra con cbernal@gesoltec.co y acepta. El permiso queda guardado. Después pulsa **Probar conexión** y **Sincronizar todas las reservas**.

Si prefieres, sigue funcionando la variable `GOOGLE_REFRESH_TOKEN` obtenida con OAuth Playground, que tiene prioridad sobre la conexión del panel.

**Qué se actualiza al instante** (en cuanto se guarda el cambio, sin esperar):

- Reserva creada, editada (fechas, habitación, estado, pagos, notas), cancelada o eliminada.
- Reservas aceptadas desde una solicitud del sitio web, y las que entran o cambian desde Booking/Airbnb.
- Check-in en línea completado por el huésped, contrato firmado o anulado.
- Cambios en la ficha del huésped (nombre, teléfono) o de la habitación (número, nombre): se actualizan todos sus eventos vigentes.
- Cambios en la hora de check-in/check-out, el nombre o la dirección del hotel: se mueven todos los eventos vigentes.

**Comprobar la conexión.** En **Alojamiento → Google Calendar** pulsa **Probar conexión**: crea y borra un evento de prueba y, si falla, muestra el error exacto de Google y qué corregir (calendario no compartido, API no habilitada, token vencido…). La tarjeta muestra también la última sincronización y su resultado.

**Si Google falla**, la reserva se guarda igual, el panel avisa y el cambio queda en una **cola de reintentos**: la función programada lo reintenta cada 15 minutos (hasta 12 horas), o puedes pulsar **Reintentar ahora**.

### B) Suscripción iCal (sin configuración)

En **Alojamiento → Google Calendar** está el enlace privado del feed (`/api/calendar/<token>.ics`). Para usarlo:

- Pulsa **Agregar a Google Calendar**, o en Google Calendar ve a *Otros calendarios → + → Desde URL* y pega el enlace.
- Google refresca las suscripciones cada pocas horas, así que el feed **no es instantáneo**. Es solo lectura.
- Si activas la opción A, **quita esta suscripción de Google Calendar** (o verás cada reserva dos veces). Suscribirla más de una vez también duplica los eventos.
- El enlace es privado. Si se filtra, cámbialo: define `CALENDAR_FEED_TOKEN` con un valor nuevo (o cambia `TOKEN_SECRET`) y vuelve a desplegar.

## Booking.com y Airbnb (iCal)

Las reservas y fechas cerradas de cada canal se importan solas **cada 15 minutos** con la función programada `ical-sync`. Las funciones programadas solo corren en el sitio publicado, no en las vistas previas de Netlify. Cada evento importado:

- se guarda como una reserva del canal y bloquea la habitación en el panel, en el motor y en el sitio público;
- se envía a Google Calendar (cbernal@gesoltec.co) si la sincronización en tiempo real está configurada, y aparece también en el enlace iCal privado;
- se actualiza si el canal cambia las fechas y se cancela sola si desaparece del canal antes de la llegada. Si vuelve a aparecer, se reactiva;
- si se cruza con otra reserva de la misma habitación, el panel muestra el aviso **«Posible sobreventa»**.

Los canales no envían todo:

- **Booking.com** no envía nombres ni valores. Marca igual las reservas y las fechas cerradas, por eso aparecen como «Ocupado en Booking.com».
- **Airbnb** envía el código de la reserva y los últimos 4 dígitos del teléfono.
- En ambos casos puedes editar la reserva para asociar el huésped, el valor y los pagos. Esos datos se conservan en las siguientes sincronizaciones. Las fechas siempre las manda el canal.

### Conectar una habitación

1. **Copia el enlace de exportación del canal:**
   - **Booking.com:** en el Extranet ve a *Tarifas y disponibilidad → Sincronizar calendarios*, elige la habitación, luego *Añadir conexión de calendario* y copia el enlace de exportación.
   - **Airbnb:** entra a *Calendario*, elige el anuncio y ve a *Disponibilidad → Conectar calendarios → Conectar a otro sitio web*. Copia el enlace «Exportar calendario».
2. En el panel ve a **Alojamiento → Booking y Airbnb → Configurar** (o abre *Habitaciones → Editar*). Pulsa **+ Agregar calendario**, elige el canal, pega el enlace y guarda. La primera sincronización corre en ese momento.
3. **Sentido contrario:** en el mismo formulario están los enlaces **«para pegar en cada canal»**.
   - Pega el de Booking en Booking (*Importar calendario*) y el de Airbnb en Airbnb (*Importar calendario*).
   - Así cada canal cierra las fechas vendidas aquí o en el otro canal.
   - Estos enlaces no contienen datos de huéspedes. Cada canal los lee a su propio ritmo: Airbnb aproximadamente cada 2–3 horas y Booking varias veces al día.

El botón **Sincronizar ahora** fuerza una lectura inmediata. Si un canal falla (enlace vencido, por ejemplo), lo ya importado no se toca y la tarjeta muestra el error.

> Como la información llega con retraso, el riesgo de sobreventa nunca es cero. Revisa el aviso «Posible sobreventa» en la pestaña Hoy.

## Notificaciones por correo

El sistema envía un correo cuando:

- alguien pide una reserva en el sitio web;
- un huésped completa el check-in en línea;
- entra o se cancela una reserva de Booking/Airbnb;
- hay una posible sobreventa;
- un calendario de canal deja de leerse.

Los avisos de canales llegan agrupados y una sola vez por novedad. El destino por defecto es **cbernal@gesoltec.co**. Se cambia en **Alojamiento → Notificaciones por correo**, donde se pueden poner varios correos separados por coma o pausar los avisos.

Configura **un** servicio de correo en Netlify (*Site configuration → Environment variables*) y vuelve a desplegar.

**Opción A: Resend (la más simple)**

1. Crea una cuenta gratuita en <https://resend.com> **con el correo cbernal@gesoltec.co**.
2. Ve a *API Keys → Create API Key* y copia la clave (`re_…`).
3. En Netlify agrega `RESEND_API_KEY` con esa clave.
4. Vuelve a desplegar y pulsa **Enviar correo de prueba** en el panel.

Sin verificar un dominio, Resend solo entrega al correo dueño de la cuenta. Para enviar a otros correos, verifica el dominio gesoltec.co en Resend (*Domains*, son unos registros DNS). Después agrega `NOTIFY_FROM`, por ejemplo `Portal Norte 170 <reservas@gesoltec.co>`.

**Opción B: Gmail de tu cuenta de Google.** Sirve si ya conectaste Google Calendar con OAuth (opción 2 de esa sección).

1. Genera el refresh token en OAuth Playground con **dos** permisos: `https://www.googleapis.com/auth/calendar.events` y `https://www.googleapis.com/auth/gmail.send`.
2. Habilita **Gmail API** en el proyecto de Google Cloud.
3. Reemplaza `GOOGLE_REFRESH_TOKEN` en Netlify y vuelve a desplegar.

Si las dos opciones están configuradas, se usa Resend. Un correo que falla nunca bloquea la reserva; el panel muestra el último resultado.

## Check-in en línea, fotos y documentos

Cada reserva tiene un **enlace privado del huésped** (`/reserva?r=…&t=…`). Está en el detalle de la reserva, en la tarjeta **Huésped en línea**, con los botones *Copiar enlace* y *Enviar por WhatsApp*. El mensaje de WhatsApp ya va escrito con los datos de la reserva.

**Qué hace el huésped en el enlace:**

- Ve su confirmación, la descarga en PDF o la comparte, y abre la ubicación y el WhatsApp del hotel.
- Hace el **check-in en línea** para cada persona, incluidos los niños.
  - Llena los datos de la TRA: documento, nacionalidad, fecha de nacimiento, procedencia, destino, motivo y transporte.
  - Toma o sube su **selfie** y la **foto del documento** (frente obligatorio, reverso opcional).
  - Para menores de edad la selfie es opcional.
- Acepta la autorización de datos (Ley 1581 de 2012).

**Qué pasa al enviar:**

- Se crean o actualizan las fichas de huéspedes, con las fotos.
- La reserva queda marcada con «Check-in en línea» y el nombre del titular.
- Te llega un correo.
- Si lo envía de nuevo, se corrigen las mismas fichas sin duplicarlas.

**Privacidad:**

- Las fotos de identidad van en un almacén separado (`portal-norte-ids`). No tienen URL pública: solo se ven con la sesión del panel.
- Se borran al eliminar la ficha del huésped o al reemplazar la foto.
- El enlace del huésped solo funciona con su código y vence 30 días después de la salida.
- El check-in en línea se cierra si la reserva se cancela o finaliza.

En la ficha del huésped (pestaña Huéspedes) también puedes tomar o subir la selfie y el documento desde el panel.

## Contrato de hospedaje y políticas (firma electrónica)

Al hacer el check-in, el huésped titular lee y firma el **contrato de hospedaje**. El contrato incluye las políticas del hotel, los términos y condiciones generales y la cláusula de no reembolso.

**Dónde se firma:**
- **En línea:** en su enlace de reserva, después de enviar el check-in (paso 4 · Contrato).
- **En recepción:** al pulsar *Check-in* en el panel, si la reserva no tiene contrato, se abre la ventana de firma para entregarle el dispositivo al huésped. También está el botón *Firmar en recepción* en el detalle de la reserva. Existe la opción «Check-in sin firma», con doble confirmación, para casos excepcionales.

**Qué debe hacer el huésped:**
1. Desplazarse hasta el final del texto.
2. Marcar las tres declaraciones: acepta las políticas y los términos, acepta que la reserva no es reembolsable y autoriza el tratamiento de datos.
3. Escribir su nombre y documento.
4. Firmar con el dedo, un lápiz o el mouse.

**Qué se guarda en la reserva:**
- El nombre y el documento de quien firma.
- La fecha y hora (Bogotá) y el medio (enlace o recepción).
- La dirección IP y el dispositivo.
- La versión del texto y un **código de verificación**: la huella SHA-256 del texto, la reserva, el firmante, la fecha y la imagen de la firma.
- El **PDF del contrato**, generado en el servidor al momento de firmar. Se guarda en el almacén privado (`portal-norte-ids`) junto con su propia huella; el huésped lo descarga desde su enlace y el panel lo abre con *Ver contrato (PDF)*.
- *Anular firma* conserva la firma anterior en el historial y permite volver a firmar.
- Los datos de la firma no se pueden modificar desde el panel.

El texto se edita en **Alojamiento → Contrato y políticas**. Formato: «# » título, «## » subtítulo, «- » viñeta, «> » cláusula destacada. Cada cambio crea una versión nueva, y los contratos ya firmados conservan la suya.

En la misma tarjeta se configura el **Wi‑Fi**, que el huésped ve solo después de firmar.

> Recomendación: pide a un abogado que revise el texto del contrato, en especial la cláusula de no reembolso frente al Estatuto del Consumidor (Ley 1480 de 2011). La firma electrónica con registro de evidencias se apoya en la Ley 527 de 1999.

## Imprimir y compartir

Los PDF se generan en el navegador, sin servicios externos:

- **Confirmación de reserva:** datos de la estadía, pago, saldo, enlace de check-in, cómo llegar y políticas. Está en el detalle de la reserva con *Descargar PDF*, *Imprimir* y *Compartir PDF*. En el celular, «Compartir PDF» abre la hoja de compartir, y desde ahí se elige WhatsApp.
- **Ficha de reserva y registro hotelero:** estancia, pago y una tarjeta por huésped con los datos TRA, la selfie y las fotos del documento. Al final lleva la autorización y las líneas de firma.
- **Listado de reservas:** pestaña Reservas → *Imprimir listado*. Usa los filtros que tengas aplicados (fechas, estado, canal, búsqueda) e incluye los totales.

## Fotos promocionales del sitio

La portada y la galería usan las fotos de `public/assets/promo/`, ya optimizadas y con la marca de agua del hotel. Para cambiarlas:

1. Reemplaza el archivo manteniendo el mismo nombre, o agrega uno nuevo.
2. Si es nuevo, regístralo en `public/assets/promo.js`: en `HERO` si va en la portada, o en `PHOTOS` con su categoría y su texto.

Si en el panel eliges una «foto de portada», esa entra primero en la rotación. Las fotos de cada habitación se siguen administrando desde el panel.

## Mantenimiento

- **Respaldo:** botón *Descargar respaldo* en el panel (JSON con hotel, habitaciones, huéspedes, reservas y solicitudes). Hazlo con regularidad.
- **Datos personales:** el sistema guarda datos de huéspedes. Publica tu política de tratamiento de datos y limita quién conoce la contraseña.
- **Concurrencia:** Netlify Blobs aplica «la última escritura gana». Para un hotel de 10 habitaciones con uno o dos administradores es suficiente; si varias personas editan la misma reserva a la vez, prevalece el último guardado.
- **Límites:** revisa los límites de funciones y almacenamiento de tu plan de Netlify.

## Pendiente / siguientes pasos

- Channel manager con API (tarifas y disponibilidad en tiempo real) si el volumen de reservas en OTAs crece.
- Pago en línea del anticipo (Wompi, Mercado Pago o PayU).
- Usuarios individuales para el equipo (en lugar de una sola contraseña).
