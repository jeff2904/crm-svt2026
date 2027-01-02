# SERVITEC R&J — PWA offline-first para talleres electrónicos

Sistema de gestión para talleres de reparación electrónica, **100 % local-first**, instalable como PWA y configurable como **marca blanca**. Viene precargado con la identidad de **SERVITEC R&J** (RUC `20610365885`, Ricardo Palma 672, Iquitos) y todos sus datos son editables desde **Ajustes**.

> Funciona sin internet: clientes, equipos, órdenes, firmas, QR, ventas, caja y reportes se guardan en `IndexedDB`. La sincronización con Supabase es opcional y funciona como espejo entre dispositivos.

---

## 1. Estado del proyecto

| Fase | Alcance | Estado |
|---|---|---|
| **Fase 1** | Modelo híbrido IndexedDB/Supabase, configuración marca blanca, buscador local, DNI/RUC, wizard de recepción, firma digital, QR de seguimiento + etiqueta QR del activo, ticket/acta 58–80 mm + Carta, temas y tipografías | ✅ Implementado |
| **Fase 2** | Órdenes, estados, reingresos, historial de equipos, seguimiento público, WhatsApp, abandono a 30 días | ✅ Implementado |
| **Fase 3** | Diagnóstico/cotización, reglas EG/FG, pagos, acta de entrega, garantía y cierre económico | ✅ Implementado |
| **Fase 4** | Inventario con costo/margen/stock, ventas de mostrador y venta libre, caja diaria, apertura/cierre y arqueo | ✅ Implementado |
| **Fase 5** | Estado de resultados, reportes por medio de pago, CSV, respaldo/restauración JSON, PWA offline | ✅ Implementado |
| **Fase 6** | Sincronización Supabase (auth, multi-taller, RLS, espejo genérico, seguimiento público), SQL listo para ejecutar | ✅ Implementado — requiere proyecto Supabase del taller |
| **Fase 7** | Login local profesional: cuenta de administrador, PBKDF2, código de recuperación, bloqueo por inactividad y gestión en Ajustes → Seguridad | ✅ Implementado |
| **Fase 8** | Recepción múltiple por lote: varios equipos, una firma, órdenes/tickets/QR independientes y agrupación `batchId` | ✅ Implementado |
| **Fase 9** | Alertas operativas por días hábiles: diagnóstico EG/FG, aprobación, repuesto, reparación, listo sin recoger y abandono calendario; feriados del Perú editables | ✅ Implementado |
| **Fase 10** | Temas por temporada: Navidad SVG, Año Nuevo, Fiestas Patrias, Semana Santa, aniversario configurable y verano amazónico; modo automático/manual, sin tocar tickets ni EG/FG | ✅ Implementado |
| **Fase 11** | Cancelación de servicio con motivo y constancia; enlaces cortos de seguimiento `/s/CODIGO` con Netlify Function; plantilla de WhatsApp más breve | ✅ Implementado |
| **Fase 12** | Ticket de recepción público `/t/CODIGO` en Carta, PDF con DNI/RUC, vencimiento a 30 días, abandono automático, aviso de 7 días y entrega excepcional | ✅ Implementado |
| **Fase 13** | QR estático de Yape en el registro de pagos y aviso de nueva versión en la PWA instalada | ✅ Implementado |
| **Fase 14** | Rechazo de garantía con informe técnico editable, 3–6 fotos anotadas, Word/PDF, numeración anual y FG vinculada | ✅ Implementado |

Verificación: `npm run typecheck`, `npm run build`, prueba de recarga **offline** con service worker y flujos E2E ejecutados en navegador (capturas en [`docs/screens`](docs/screens)).

---

## 2. Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4** con tokens semánticos y variables CSS por tema
- **Dexie 4 / IndexedDB** para persistencia local
- **Supabase JS** para sincronización opcional
- **React Router 7** (HashRouter, ideal para hosting estático)
- **Lucide React** para iconografía vectorial (sin emojis)
- **QRCode.react** para el QR de seguimiento y el QR de la etiqueta del activo
- **signature_pad** para firma táctil/mouse
- **html-to-image** para compartir tickets como PNG por WhatsApp
- **vite-plugin-pwa / Workbox** para instalación y caché offline
- Tipografías empaquetadas offline: **Plus Jakarta Sans**, **Inter**, **JetBrains Mono**

---

## 3. Arquitectura

```
┌──────────────────────────────────────────────────────────────┐
│  UI (React + Tailwind + Lucide)                              │
│  Dashboard · Recepción · Órdenes · Clientes · Ventas         │
│  Inventario · Caja · Reportes · Ajustes · Seguimiento        │
└───────────────┬──────────────────────────────────────────────┘
                │ hooks / servicios de dominio
┌───────────────▼──────────────────────────────────────────────┐
│  Dominio                                                     │
│  orders.ts  (folios, intake, estados, pagos, entrega)        │
│  cash.ts    (apertura/cierre, arqueo, movimientos)           │
│  sales.ts   (ventas, stock, productos)                       │
│  reports.ts (P&L, series, top productos/marcas)              │
│  backup.ts  (exportar/validar/restaurar)                     │
└───────────────┬───────────────────────────┬──────────────────┘
                │                           │
┌───────────────▼──────────────┐  ┌─────────▼─────────────────┐
│  Dexie / IndexedDB           │  │  Supabase (opcional)      │
│  settings, clients,          │  │  sync_rows (espejo JSON)  │
│  equipment, orders,          │  │  shops / shop_members     │
│  products, sales,            │  │  RLS + public_track()     │
│  transactions, cashSessions  │  │  Auth email/password      │
└──────────────────────────────┘  └───────────────────────────┘
                │
        ┌───────▼────────┐
        │ PWA / Workbox  │  precache de app, fuentes e iconos
        └────────────────┘
```

### Decisiones clave

- **Local-first real**: ninguna pantalla depende de la red. Las APIs de DNI/RUC y Supabase son mejoras opcionales.
- **Una sola fuente de verdad local**: toda escritura pasa por Dexie; la nube recibe un espejo.
- **Espejo genérico en Supabase** (`sync_rows`): evita duplicar el esquema relacional y permite evolucionar el modelo local sin migraciones de nube. Cada fila lleva `entity`, `row_id`, `updated_at`, `deleted` y `data jsonb`.
- **Sincronización LWW** (last-write-wins por `updatedAt`) con cursores de subida/bajada y tombstones para borrados lógicos. Los conflictos se contabilizan y se conserva la versión local.
- **Credenciales de Supabase nunca se suben** en el espejo; cada dispositivo las configura una vez. El rol `service_role` no se usa en el cliente.
- **Seguimiento público** con `public_track(token)` `SECURITY DEFINER`: devuelve solo folio, estado, equipo, fechas y contacto del taller; nunca datos personales, diagnóstico ni pagos.

---

## 4. Flujo de datos

1. Primer arranque: `ensureDatabase()` crea la configuración por defecto (SERVITEC R&J).
2. Cada operación usa transacciones Dexie: por ejemplo, recepción = cliente + equipo + orden + pago de diagnóstico + correlativos, todo o nada.
3. `updatedAt` en cada fila permite que el motor de sync detecte cambios sin una tabla outbox.
4. Si Supabase está activo:
   - `push`: sube filas con `updatedAt > lastPushedAt` a `sync_rows`.
   - `pull`: baja `sync_rows` con `updated_at > lastPulledAt` y aplica por LWW.
   - Se ejecuta al conectar, cada 15 s (autoSync), al recuperar conexión, al volver a la pestaña y casi al instante cuando hay un cambio local (`svt:changed`), un Broadcast de Supabase o un evento Realtime.
- **Realtime Broadcast** avisa a los demás navegadores después de cada push; el polling de 15 s es el respaldo.
- **Configuración:** los cambios locales de branding/tema/marcas se marcan como pendientes y se suben antes de aplicar la nube. Si no hay edición local pendiente, la nube manda, evitando que una migración o un reloj desfasado bloquee el branding.
- **Correlativos en la nube**: antes de crear una orden/venta, la app reserva el folio con `claim_folio` en Supabase. Si la función no está instalada, falla la red o no hay sesión, la recepción **no se bloquea**: usa el contador local y muestra una advertencia para ejecutar el SQL. Sin nube u offline se usa el contador local (con el riesgo propio del modo offline).
5. Los correlativos (`EG`, `FG`, `EQ`, `V`) se consumen de forma atómica y son editables (prefijo, año, siguiente, dígitos).

### Acceso y seguridad

Hay tres capas complementarias:

- **Cuenta del taller en la nube (Supabase Auth):** correo + contraseña; es la identidad principal y la recuperación maestra. Un dispositivo nuevo muestra **Mi cuenta**, no “Crear cuenta”.
- **PIN local:** protege el desbloqueo del dispositivo y permite trabajar sin internet. Se crea al autorizar el dispositivo; no se sincroniza ni reemplaza la contraseña de la cuenta.
- **Vinculación por QR:** desde **Ajustes → Dispositivos**, un administrador genera una invitación temporal de un solo uso para un administrador o un técnico. El dispositivo nuevo escanea el QR y crea su PIN local. No recibe la contraseña del administrador ni crea una cuenta con correo.

La contraseña local heredada sigue disponible en equipos que ya tenían una cuenta local; si se quiere migrar al acceso en la nube, el usuario entra una vez desde **Entrar con la cuenta del taller** y define su nuevo PIN. Los dispositivos técnicos reciben una identidad técnica de Supabase, de modo que el administrador puede revocarlos individualmente.

Los roles son:

- **Administrador:** acceso completo, ajustes, ventas, caja, inventarios, reportes, dispositivos y sincronización.
- **Técnico:** panel operativo, recepción, órdenes, clientes/equipos, informes y los cobros necesarios de una orden. El servidor bloquea la escritura de configuración, ventas, caja, inventario, reportes financieros y ajustes; no puede gestionar dispositivos ni usuarios.

Los datos locales se siguen guardando en IndexedDB y se sincronizan con Supabase. Un dispositivo nuevo necesita internet la primera vez para autenticarse o canjear el QR; después puede trabajar sin conexión.

La contraseña de la cuenta local se guarda con **PBKDF2-SHA-256, sal aleatoria y 210.000 iteraciones**; el PIN local de un dispositivo en la nube usa el mismo mecanismo. La sesión puede recordarse y se bloquea por inactividad (15 minutos por defecto, configurable en **Ajustes → Seguridad**).

> La cuenta local heredada es una protección de dispositivo; el administrador puede revocar un dispositivo vinculado, pero un atacante con acceso físico y DevTools todavía podría manipular IndexedDB para el uso local. Para que la revocación sea inmediata también en modo offline se requeriría cifrado de datos local con llave de servidor.

---

## 5. Reglas de negocio EG / FG

### En garantía (EG) — acento verde

- Correlativo `EG-2026-0001`.
- Costo para el cliente: **S/ 0.00**.
- Marca desde catálogo editable (TCL, Philips, AOC, Imaco, ESAB por defecto).
- Datos de compra/garantía: tienda, boleta/factura, fecha.
- Liquidación opcional del proveedor: se registra como ingreso en caja y en el P&L.

### Fuera de garantía (FG) — acento azul

- Correlativo `FG-2026-0001`.
- No solicita proveedor, tienda ni boleta.
- Diagnóstico configurable (S/ 30 por defecto), cobrable al ingreso.
- **Si el cliente acepta la reparación**: el monto del diagnóstico se aplica al total acordado; no se duplica en reportes.
- **Si rechaza o el equipo es irreparable**: el diagnóstico no se reembolsa y queda como ingreso por diagnóstico.

### Fórmulas usadas

```
cargo FG aceptado       = total acordado (repuestos + mano de obra − descuento)
cargo FG rechazado      = tarifa de diagnóstico
pagado                  = suma de pagos (diagnóstico + abonos + reparación)
saldo                   = cargo − pagado
ingreso reconocido      = 0 si la orden no está cerrada
                        = total acordado si FG aceptada y cerrada
                        = diagnóstico si FG rechazada/irreparable y cerrada
                        = liquidación si EG cerrada
costo directo           = costo interno de repuestos (FG aceptada) + costo de ventas
utilidad neta           = ingresos − costos directos − gastos operativos
```

- Los **abonos** son flujo de caja; el ingreso se reconoce al cierre para no duplicar.
- Las **compras de repuesto** se muestran como salida de caja y **no** se suman como gasto del período, para no duplicar el costo del repuesto usado.
- La caja muestra **flujo real** (movimientos por medio de pago); el reporte muestra **devengado + flujo** por separado.

---

## 6. Módulos y rutas

| Ruta | Módulo | Puntos clave |
|---|---|---|
| `/login` | Inicio de sesión | PIN local/cuenta heredada, sesión recordada, bloqueo |
| `/acceso` | Acceso del taller | Mi cuenta de Supabase, vinculación QR, PIN local |
| `/setup` | Primer inicio local | Crear administrador local + código de recuperación |
| `/recuperar` | Recuperación local | Restablecer contraseña con código local |
| `/` | Panel | KPIs, ingresos 7 días, alertas, últimas recepciones, resumen del mes |
| `/recepcion` | Wizard 4 pasos | Buscador local, DNI/RUC API, QR de activo, firma, QR de seguimiento |
| `/ordenes` | Órdenes | Búsqueda, filtros, estados, abandono, saldos, WhatsApp |
| `/ordenes/:id` | Detalle | Cotización, diagnóstico, pagos, entrega, acta, historial |
| `/clientes` | Clientes | Ficha, equipos, servicios, contacto |
| `/ventas` | Mostrador | Catálogo + carrito + venta libre + recibo |
| `/inventario` | Inventario | Costo, precio, margen, stock mínimo, ajustes |
| `/caja` | Caja | Apertura, ingresos/gastos, arqueo, cierre imprimible |
| `/reportes` | Reportes | Estado de resultados, caja, top productos/marcas, CSV |
| `/ajustes` | Configuración | Negocio, marca, operación, documentos, seguridad, integraciones, datos |
| `/s/:token` | Seguimiento | Página pública del cliente (QR 1) |
| `/e/:code` | Ficha de equipo | Historial técnico: fallas, trabajos, repuestos, técnico y garantía (QR 2) |

### Wizard de recepción

1. **Cliente**: búsqueda local por DNI/RUC/nombre/teléfono; si no existe y la API está activa, consulta automática; validación de 8/11 dígitos, RUC 10/20 + dígito verificador, celular 9 dígitos.
2. **Servicios y equipos**: uno o varios equipos en la misma recepción; cada uno con su EG/FG, escaneo QR, reingreso, marca/modelo/serie.
3. **Fallas y estado**: por equipo: falla, accesorios, checklist, fotos, datos de garantía o diagnóstico.
4. **Revisión y firma**: resumen por equipo, una sola firma/términos, correlativo al confirmar y creación atómica de todas las órdenes.

### Recepción múltiple / lote

Un cliente puede traer varios equipos el mismo día. Se registran en **una sola sesión** y se crean **órdenes independientes**:

- Un `batchId` y `batchCode` (ej. `LOTE-20261212-ABCD`) agrupan la visita.
- Cada equipo conserva su folio EG/FG, código EQ, QR de seguimiento, ticket, etiqueta, estado, diagnóstico, pagos, garantía e historial.
- Una sola firma y aceptación de términos para todo el lote.
- El detalle de cada orden muestra **“Otros equipos del lote”**.
- La pantalla final lista todos los tickets/etiquetas y permite imprimirlos por separado.
- No se crea un ticket combinado: cada producto tiene el suyo.

### Historial técnico por equipo

Cada orden conserva y muestra, por visita:

- Falla reportada.
- **Trabajo técnico realizado** (diagnóstico, repuestos cambiados y pruebas), editable en el detalle de la orden y capturado también al entregar.
- Repuestos y mano de obra con precios.
- Técnico responsable, diagnóstico, pagos, garantía y fechas de entrega.

Se consulta desde la ficha del equipo (`/e/:code`), desde el detalle de la orden (historial de servicios anteriores) y al escanear el QR en una nueva recepción, que muestra el último servicio y un enlace al historial completo. El trabajo realizado se imprime en el acta de entrega.

### Alertas operativas por días hábiles

Se calculan al vuelo en Panel, Órdenes y Detalle; no se guardan como filas aparte.

- **Días hábiles:** lunes a viernes. Sábado, domingo y feriados no cuentan.
- **Feriados:** lista inicial editable de feriados nacionales del Perú (2026–2027).
- **Diagnóstico / revisión:** 2 días hábiles desde la recepción, para EG y FG.
  - FG se cierra con diagnóstico/cotización; “revisado” sin cotización no lo cierra.
  - EG se cierra con **Marcar revisado**.
- **Esperando aprobación:** 3 días hábiles.
- **Esperando repuesto:** 7 días hábiles.
- **En reparación:** 3 días hábiles.
- **Listo sin recoger:** 3 días hábiles.
- **Abandono:** 30 días calendario.
- Todos los plazos son configurables en **Ajustes → Operación → Alertas de atención**.
- La alerta aparece **después** del plazo: con 2 días hábiles, salta al tercer día hábil.

### Cancelación de un servicio

Cuando el cliente desiste:

1. Abre la orden y pulsa **Cancelar servicio**.
2. Registra el motivo.
3. Confirma. La orden pasa a **Cancelado** y se conserva el folio.
4. Si hubo cobro o devolución, regístralo en **Caja**.
5. Imprime la **Constancia de cancelación**.
6. Si el equipo se devuelve, usa **Registrar entrega del equipo**; el estado sigue siendo Cancelado y se guarda la firma.

El ticket no se elimina ni se reutiliza el correlativo. Las ventas, pagos y movimientos de caja se conservan.

### Enlaces cortos de seguimiento

- Cada orden recibe un `publicCode` de 8 caracteres.
- Si configuras **Ajustes → Integraciones → URL base para enlaces cortos**, el link queda:
  `https://tu-dominio/s/AB12CD`
- El link corto ya **no incluye** la URL ni la anon key de Supabase.
- La ruta `/s/:code` la redirige Netlify a la app React (`SeguimientoPage`), la misma pantalla del enlace largo.
- La app consulta `netlify/functions/track.mjs?code=...&format=json`, que llama a la RPC `public_track_code`.
- El enlace corto y el largo muestran el mismo folio, estado, progreso, historial, contacto y diseño; el corto no lleva credenciales en la URL.
- El QR del ticket y el mensaje de WhatsApp usan el enlace corto cuando está configurado.
- Si no configuras la URL base, se conserva el enlace largo anterior.
- Requiere desplegar Functions (Git o Netlify CLI) y las variables `SUPABASE_URL` y `SUPABASE_ANON_KEY` en Netlify.
- El service worker excluye `/s/` de su fallback de navegación; así `/s/CODIGO` llega a la redirección de Netlify y no se queda cacheado como app.
- Si la app quedó abierta bajo `/s/CODIGO#/...`, los enlaces nuevos se generan desde la raíz. Los enlaces mal formados anteriores deben regenerarse.

### Ticket de recepción público

- Solo las órdenes nuevas tienen `ticketEnabled` y snapshot de términos.
- El enlace es `https://tu-dominio/t/CODIGO` y muestra el ticket Carta completo, sin enmascarar, en una página React.
- Para descargar el PDF se pide el DNI registrado o el RUC de la empresa; la validación se hace en servidor con `public_ticket_verify`.
- El ticket vence a los 30 días calendario (`ticketExpiresAt`).
- Después del vencimiento se muestra **Producto declarado en abandono** y la nota legal; si fue entregado o cancelado, se muestra ese estado.
- El abandono es automático a los 30 días. El sistema muestra una alerta desde 7 días antes y bloquea la entrega; el taller puede habilitar una **entrega excepcional** con motivo, usuario y fecha registrados.
- La página desactiva selección, clic derecho y atajos de impresión/guardado como disuasivo. No se puede impedir una captura del sistema operativo o de una cámara; no es una medida de seguridad garantizada.
- El PDF se genera en el navegador desde la misma hoja Carta con `html-to-image` + `jsPDF`; el texto queda como imagen.

---

## 7. QR de seguimiento, etiqueta y documentos

- **QR de seguimiento del cliente**: `#/s/<trackingToken>`; va **solo en el ticket de ingreso** y muestra estado, equipo, fechas, contacto y WhatsApp.
- **QR del activo**: `#/e/EQ-2026-0001`; se imprime en la **etiqueta adhesiva** (no en el ticket); abre la ficha del equipo e historial y permite reingreso.
- **Formatos**:
  - Tiketera 80 mm (`@page size: 80mm auto`)
  - Tiketera 58 mm (`@page size: 58mm auto`)
  - Tamaño Carta (`@page size: letter`, hoja 215.9 × 279.4 mm)
- **Documentos**: ticket de ingreso, acta de entrega, etiqueta de activo, recibo de venta, cierre de caja, constancia de abandono.
- **Acentos**: verde `EG`, azul `FG`, color institucional para reportes.
- El **ticket** incluye el QR de seguimiento, logo, sello, RUC, dirección, teléfono, horario, checklist, términos, nota legal y firmas.
- El **acta de entrega no lleva QR** (el caso ya está cerrado); conserva las firmas, el detalle del trabajo y el cierre económico.
- La **etiqueta del activo** es independiente y contiene el QR del equipo.

> **Seguimiento entre dispositivos**: el QR incluye credenciales públicas de Supabase (`anon key`) **solo si la nube está configurada**. Sin nube, el seguimiento funciona en el dispositivo del taller; el enlace de WhatsApp no podrá resolver el estado en un teléfono ajeno. Es una consecuencia del diseño offline-first sin servidor propio.

---

## 8. Marca blanca y configuración

En **Ajustes**:

- **Negocio**: nombre, eslogan, RUC, dirección, ciudad, teléfono, WhatsApp, correo, horario, responsable.
- **Marca y tema**: color institucional, acento EG y FG, tema claro/oscuro/automático, logo, sello, monograma, visibilidad del logo y **tema por temporada**.
- **Operación**: ciudad, marcas, tiendas, tipos de equipo, accesorios, medios de pago, tarifas, garantía, abandono, alertas por días hábiles, feriados editables, correlativos y **QR estático de Yape** (imagen, titular e indicación).
- **Documentos**: términos, acta, nota legal, garantía, abandono, firma, pie de página, formato inicial, QR/horario.
- **Integraciones**: API DNI/RUC (apiperu, apisperu, Decolecta o URL personalizada/proxy) y Supabase.
- **Datos**: respaldo JSON, restauración, CSV, almacenamiento, instalación PWA, borrado total.

### Cobro con Yape

En **Ajustes → Operación → QR de Yape** se sube una imagen estática del QR. Al registrar un pago en una orden con saldo pendiente y elegir **Yape**, el modal muestra:

- El QR configurado.
- El monto a pagar y el saldo pendiente.
- El saldo restante si el pago es parcial.
- El titular y la indicación de cobro.
- Un aviso de que el QR es estático y el cliente debe escribir el monto.

El pago sigue siendo manual: el personal verifica el abono en Yape y luego pulsa **Registrar pago**. La imagen del QR se guarda en la configuración local y no requiere conexión.

### Actualizaciones de la PWA

La PWA está en modo **prompt** (no se recarga sola al publicar una versión nueva). Cuando hay una nueva versión:

- Aparece un aviso superior con **Nueva versión disponible**.
- El usuario puede pulsar **Actualizar ahora** o **Más tarde**.
- Si la app está completamente cerrada, el aviso aparece cuando se vuelve a abrir y el service worker detecta la versión nueva.
- No se recarga automáticamente para no interrumpir una recepción, pago o firma abiertos.

### Informe técnico de rechazo de garantía

En una orden EG se puede abrir **Rechazar garantía**. El flujo:

1. Elige el motivo: humedad, líquido extraño, líquido no visible con olor y oxidación, pantalla rota, daño físico, oxidación, intervención de terceros u otro.
2. Adjunta entre 3 y 6 fotos:
   - Foto 1: evidencia de la falla.
   - Foto 2: modelo y número de serie.
   - Foto 3 (opcional): adicional.
   - Galería: humedad, oxidación, corrosión o daño físico.
3. Anota las fotos con círculos, flechas y texto libre. La foto original se conserva.
4. Edita el contenido del informe. Las plantillas por motivo y el listado de marcas se editan en **Ajustes → Informes**.
5. Firma como responsable y finaliza. Se asigna el número anual `INFORME 2027 – N°001` y la orden pasa a **Garantía rechazada**.
6. Descarga Word o PDF o comparte el PDF por WhatsApp.
7. Si el cliente acepta reparación pagada, crea una **FG vinculada**. Solo copia cliente, equipo y falla reportada; la EG conserva informe, evidencias y trazabilidad.

El informe final usa el diseño A4 de la aplicación de informes: tipografía Inter, tabla de encabezado, fotos en dos columnas con recorte proporcional, logos de pie, firma del responsable y pie final del taller. El PDF se genera por secciones con `html2canvas` + `jsPDF`; el Word es un `.docx` real con la misma estructura, fuentes y tamaños, y se ajusta al máximo al PDF.

El informe final queda bloqueado como versión final. El cliente firma el acta de entrega; el informe lleva la firma del responsable de la revisión. La numeración es anual y el contador se puede revisar en **Ajustes → Operación → Correlativos**.

La identidad se aplica al título del navegador, favicon dinámico (si hay logo), barra de tema, tickets y reportes. El **nombre de instalación PWA** del `manifest.webmanifest` es estático; para una marca blanca totalmente distinta se ajusta `vite.config.ts` y se genera un build por cliente (recomendado para licenciamiento).

### Tema por temporada

- **Navidad** (1–26 dic): SVG propio de bola/estrella, rojo y dorado.
- **Año Nuevo** (27 dic–6 ene): Lucide `Sparkles`.
- **Fiestas Patrias** (20–31 jul): Lucide `Flag`.
- **Semana Santa**: Lucide `Church`, según Pascua.
- **Aniversario del taller**: Lucide `PartyPopper`, fecha configurable.
- **Verano amazónico** (7 ene–20 mar): Lucide `Sun`.
- **Neutral**: sin adorno.

Solo cambian acentos, chips y el adorno decorativo. No cambian botones, EG/FG, estados ni documentos. En **Ajustes → Marca y tema** se elige automático, manual o desactivado; el modo manual solo está disponible allí. El aniversario requiere fecha `MM-DD`.

Los tickets, actas y PDFs se imprimen con el tema neutral. El adorno se oculta en `@media print` y nunca se usa en los documentos.

---

## 9. Instalación y desarrollo

Requisitos: Node.js 20+ (incluye npm).

```bash
npm install
npm run dev          # desarrollo en http://localhost:5173
npm run typecheck    # verificación TypeScript
npm run build        # build de producción + service worker
npm run preview      # sirve dist en http://localhost:4173
```

Este proyecto usa **npm** por defecto (`package-lock.json`). `start.cmd` también usa npm.

También puedes hacer **doble clic en [`start.cmd`](start.cmd)**: verifica Node/npm, instala dependencias si falta `node_modules` y arranca el servidor en `http://localhost:5173`.

> Si PowerShell bloquea `npm.ps1` por la política de ejecución, usa `npm.cmd run dev` o ejecuta `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` en una PowerShell nueva.

> **No mezcles npm y pnpm en la misma carpeta.** Si `node_modules` fue creado con pnpm, `npm install` puede fallar con `Cannot read properties of null (reading 'matches')`. En ese caso, detén el servidor, borra `node_modules` y recién entonces ejecuta `npm install`. No necesitas `npm install` si las dependencias ya están instaladas: `npm run dev` y `npm run build` funcionan igual.

Para instalar la PWA, publica `dist/` en HTTPS (Netlify, Vercel, Cloudflare Pages, Nginx, etc.) y usa **Instalar aplicación** desde el navegador. El `HashRouter` no requiere rewrites del servidor.

La guía paso a paso de producción (Supabase, API DNI/RUC, hosting, HTTPS, checklist y mantenimiento) está en [`docs/PRODUCCION.md`](docs/PRODUCCION.md).

---

## 10. Configurar Supabase (opcional)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor** ejecuta [`supabase/schema.sql`](supabase/schema.sql) si es un proyecto nuevo. Si ya tienes la instalación anterior, ejecuta solo [`supabase/migrations/20270102_access_devices_roles.sql`](supabase/migrations/20270102_access_devices_roles.sql). También puedes copiar el SQL desde Ajustes → Integraciones.
3. Activa **Authentication → Providers → Email**. Para pruebas rápidas puedes desactivar la confirmación por correo.
4. Activa **Authentication → Providers → Anonymous Sign-Ins**. Lo necesitan los dispositivos vinculados por QR para obtener una identidad técnica propia.
5. En Ajustes → Integraciones → Sincronización conecta el taller con la URL, la `anon key` y la cuenta del taller. Esto crea el taller y el primer propietario.
6. Para que un **dispositivo nuevo** pueda mostrar “Mi cuenta” sin pedir primero la configuración, declara en el hosting (por ejemplo Netlify → Site configuration → Environment variables) y vuelve a desplegar:
   - `VITE_SUPABASE_URL=https://tu-proyecto.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=tu-anon-key`
   - Opcional: `VITE_SUPABASE_SHOP_ID=...` si la cuenta administra más de un taller.
   La `anon key` es pública por diseño; la seguridad está en RLS.
7. En un dispositivo nuevo elige **Mi cuenta** e inicia sesión con el correo del taller, o **Vincular dispositivo** si tienes un QR generado desde Ajustes → Dispositivos. El CRM descarga los datos y pide un PIN local.

### Esquema de nube

- `shops`, `shop_members`: taller y usuarios con rol `owner`, `admin` o `technician`.
- `sync_rows`: espejo genérico por `(shop_id, entity, row_id)`.
- `sync_rows_lww_guard`: trigger que impide que un upsert atrasado pise una fila más nueva.
- `shop_counters` + `claim_folio()`: contador atómico por taller para evitar correlativos duplicados.
- `shop_devices` + `device_pairings`: dispositivos vinculados e invitaciones QR temporales de un solo uso.
- `create_device_pairing`, `redeem_device_pairing`, `list_shop_devices`, `revoke_shop_device`: invitaciones y revocación.
- Publicación Realtime de `sync_rows` para reflejar cambios entre navegadores.
- `get_or_create_shop(uuid, text)`: empareja la cuenta con un taller.
- `public_track(text)`: consulta pública mínima para el QR del cliente.
- RLS: los administradores acceden a todo; los técnicos leen su operación y escriben `clients`, `equipment`, `orders`, `technicalReports` y `transactions` (pagos de sus órdenes). `settings` solo lo leen; no escriben configuración ni finanzas administrativas. `public_track` es la única lectura anónima.

---

## 11. Respaldo y restauración

- **Respaldo JSON**: configuración completa, clientes, equipos, órdenes, productos, ventas, movimientos y cierres. Se descarga desde Ajustes → Datos.
- **Restauración**: valida estructura y versión, pide confirmación y reemplaza los datos locales; reinicia cursores de sync y recarga.
- **CSV**: órdenes, clientes, inventario, ventas y estado de resultados.
- El respaldo incluye credenciales de integración; guárdalo en un lugar seguro.

---

## 12. Verificación realizada

- `npm run typecheck` sin errores.
- `npm run build` correcto: precache de 32 entradas (~1.6 MiB), `sw.js` generado.
- **PWA offline**: carga inicial, service worker activo, recarga con red deshabilitada y app funcional (`docs/screens/79-pwa-offline.png`).
- **Login local**: creación de administrador, código de recuperación, bloqueo por inactividad, desbloqueo, cierre de sesión, recuperación de contraseña y cambio de contraseña verificados en navegador.
- **Recepción múltiple**: lote de 2 equipos (FG + EG), una firma, dos órdenes independientes con folios/QR/tickets propios y mismo `batchCode`, verificado en navegador (`docs/screens/111-batch-success.png`).
- **Alertas operativas**: datos con antigüedad forzada para diagnóstico FG, revisión EG y espera de repuesto; Panel agrupado, detalle con acción, filtro en Órdenes y configuración de feriados verificados (`docs/screens/113-alerts-dashboard.png`, `docs/screens/114-alert-order-detail.png`, `docs/screens/115-alert-settings.png`, `docs/screens/116-alerts-orders-filter.png`). “Marcar revisado” cerró la alerta EG y cambió el estado a Diagnóstico.
- **Temas por temporada**: resolución automática por fecha, Navidad con SVG propio, modo manual Fiestas Patrias con Lucide y configuración en Ajustes verificados en navegador (`docs/screens/117-season-dashboard.png`, `docs/screens/118-season-settings.png`, `docs/screens/119-season-fiestas.png`).
- **Cancelación y enlace corto**: cancelación con motivo, cierre sin reutilizar folio, constancia imprimible y `https://dominio/s/CODIGO` con código de 8 caracteres verificados (`docs/screens/123-cancel-order.png`, `docs/screens/124-cancel-constancia.png`).
- **Enlace corto con la misma pantalla React**: `/s/CODIGO` carga la app y consulta la API de seguimiento; progreso, historial, contacto y diseño idénticos al enlace largo (`docs/screens/125-short-react-page.png`).
- **Ticket público**: `/t/CODIGO` muestra la hoja Carta completa, pide DNI/RUC para descargar el PDF y registra el vencimiento (`docs/screens/126-public-ticket.png`).
- **Ticket vencido**: a los 30 días muestra el aviso de abandono y el PDF legal (`docs/screens/127-ticket-abandoned.png`).
- **PWA + login offline**: recarga sin red con sesión activa y cuenta local (`docs/screens/109-auth-pwa-offline.png`).
- **E2E** en navegador real (Chrome headless + CDP):
  - Recepción FG con búsqueda, QR, checklist, diagnóstico, firma y ticket.
  - Cotización, aprobación, pago, entrega y acta (PDF/impresión).
  - Recepción EG, liquidación, entrega y acta verde.
  - Diagnóstico cobrado + rechazo → no reparado, S/ 30 no reembolsable, saldo 0.
  - Venta de mostrador con descuento de stock, recibo y caja.
  - Apertura de caja, gasto, cierre con diferencia y cierre imprimible.
  - Estado de resultados conciliado: ingresos, costos, utilidad y caja.
  - DNI/RUC con API simulada local: autocompletado de nombre y dirección.
  - Impresión real en media `print`: 80 mm y Carta.
- **No verificado en vivo**: Supabase (requiere proyecto/credenciales del taller), escáner QR con cámara física y envío real por WhatsApp. El código y el SQL están preparados; se recomienda una prueba de aceptación con el proyecto del taller.

---

## 13. Estructura del proyecto

```
.
├── index.html
├── package.json
├── vite.config.ts               # React, Tailwind, PWA manifest/workbox
├── public/
│   ├── favicon.svg
│   └── icons/                   # 192, 512, maskable, apple-touch
├── supabase/
│   └── schema.sql               # tablas, RLS, RPC de taller y tracking
├── src/
│   ├── main.tsx / App.tsx
│   ├── index.css                # tokens, temas, print CSS, fuentes
│   ├── lib/
│   │   ├── types.ts             # modelo de datos
│   │   ├── db.ts                # Dexie, seed, correlativos
│   │   ├── orders.ts            # intake, estados, pagos, entrega
│   │   ├── order-math.ts        # cargos, saldos, reconocimiento
│   │   ├── alerts.ts            # alertas por etapa y prioridad
│   │   ├── business-days.ts     # días hábiles y feriados
│   │   ├── seasons.ts           # reglas, fechas y Pascua de temporadas
│   │   ├── use-now.ts           # refresco periódico de alertas
│   │   ├── cash.ts / sales.ts   # caja, inventario y ventas
│   │   ├── reports.ts           # P&L, series, top
│   │   ├── backup.ts            # respaldo/restauración
│   │   ├── supabase.ts / sync.ts # auth, RPC, motor LWW
│   │   ├── local-auth.ts        # PBKDF2, cuenta local, recuperación
│   │   ├── auth-session.ts      # sesión, bloqueo, último acceso
│   │   ├── dni.ts               # APIs DNI/RUC
│   │   ├── links.ts             # QR, WhatsApp, plantillas
│   │   └── utils.ts             # fechas Lima, dinero, validaciones
│   ├── providers/               # Settings, Auth, Sync, Print, Seasonal, toasts
│   ├── components/
│   │   ├── ui/                  # botones, campos, modales, firma, QR
│   │   ├── season/              # adornos Lucide y SVG de Navidad
│   │   ├── settings/            # sección de temporadas
│   │   ├── auth/                # login, setup, recuperación, bloqueo
│   │   ├── layout/AppShell.tsx  # sidebar, topbar, nav móvil
│   │   ├── brand/Logo.tsx
│   │   ├── clients/ClientFormModal.tsx
│   │   └── print/               # documentos 80/58/Carta
│   └── pages/                   # dashboard, recepción, órdenes, auth, etc.
├── scripts/                      # generador de iconos y QA CDP
├── netlify/functions/decolecta.mjs # proxy DNI/RUC (opcional, requiere Functions)
├── netlify/functions/track.mjs    # API JSON de seguimiento (y respaldo HTML)
├── netlify/functions/ticket.mjs   # API del ticket público (datos y verificación DNI/RUC)
└── docs/screens/                 # capturas de verificación
```

---

## 14. Limitaciones conocidas y siguientes pasos

- **Sync LWW + Realtime**: resolución por `updatedAt`, sin merge campo a campo. Los correlativos se reservan en la nube cuando hay conexión; si dos dispositivos crean órdenes **offline** simultáneamente, el fallback local aún podría repetir folios. Para evitarlo por completo se necesitaría reservar bloques offline.
- **Roles y dispositivos**: el servidor ya diferencia `owner`, `admin` y `technician` y aplica RLS. No hay todavía una pantalla para invitar técnicos por correo (los técnicos entran por QR); la asignación de órdenes a un técnico concreto tampoco existe.
- **Acceso local**: el PIN y la sesión local protegen el uso casual del dispositivo. Un atacante con acceso físico y DevTools puede manipular IndexedDB; la revocación en la nube impide sincronizar, pero el dispositivo puede conservar datos descargados mientras esté sin conexión.
- **Impuestos**: los importes se tratan como precios finales; no se calcula IGV ni comprobantes electrónicos SUNAT. Se puede añadir una capa tributaria.
- **PWA manifest**: nombre/íconos de instalación estáticos; el resto de la marca es dinámico. Para licenciar a otro taller, genera un build con su manifest.
- **Seguimiento sin nube**: el QR del cliente requiere Supabase para abrirse en un teléfono ajeno; sin nube funciona en el dispositivo del taller.
- **Escáner QR**: depende de `BarcodeDetector` (Chrome/Android); hay entrada manual como respaldo.
- **WhatsApp**: se abre `wa.me` con mensaje/enlace y se puede compartir el ticket como PNG; no hay API oficial de WhatsApp Business.

---

## 15. Capturas

| | |
|---|---|
| Panel (oscuro) ![Panel](docs/screens/24-dashboard-filled.png) | Panel (claro) ![Panel claro](docs/screens/41-dashboard-light.png) |
| Recepción ![Recepción](docs/screens/02-recepcion-paso1.png) | Éxito EG ![Éxito EG](docs/screens/46-eg-success.png) |
| Orden FG ![Orden](docs/screens/09-orden-detalle.png) | Reportes ![Reportes](docs/screens/22-reportes.png) |
| Ticket 80 mm (print) ![Ticket](docs/screens/73-print-80.png) | Carta (print) ![Carta](docs/screens/72-print-letter.png) |
| PWA offline ![Offline](docs/screens/79-pwa-offline.png) | Seguimiento móvil ![Seguimiento](docs/screens/65-seguimiento-mobile.png) |
| Alertas del panel ![Alertas](docs/screens/113-alerts-dashboard.png) | Configuración de alertas ![Ajustes alertas](docs/screens/115-alert-settings.png) |
| Detalle con alerta EG ![Alerta EG](docs/screens/114-alert-order-detail.png) | Filtro de alertas ![Filtro](docs/screens/116-alerts-orders-filter.png) |
| Navidad automática ![Temporada Navidad](docs/screens/117-season-dashboard.png) | Configuración de temporadas ![Temporadas](docs/screens/118-season-settings.png) |
| Fiestas Patrias manual ![Fiestas](docs/screens/119-season-fiestas.png) | Login con temporada ![Login](docs/screens/120-season-login.png) |
| Cancelación ![Cancelación](docs/screens/123-cancel-order.png) | Constancia de cancelación ![Constancia](docs/screens/124-cancel-constancia.png) |
| Enlace corto con React ![Enlace corto](docs/screens/125-short-react-page.png) | Ticket público Carta ![Ticket público](docs/screens/126-public-ticket.png) |
| Ticket vencido / abandono ![Abandono](docs/screens/127-ticket-abandoned.png) | Entrega excepcional ![Excepción](docs/screens/128-abandonment-unlock.png) |
| Pago con Yape ![Yape](docs/screens/129-yape-qr.png) | |

---

## 16. Uso y licencia

Proyecto privado de **SERVITEC R&J**. La marca, los textos legales y los datos de ejemplo son responsabilidad del taller que lo opera. Para licenciarlo a terceros, cambia la identidad en Ajustes y genera un build con el manifest correspondiente.

