# Puesta en producción — SERVITEC R&J

Guía operativa para publicar la PWA, configurar Supabase y conectar la consulta de DNI/RUC.

La aplicación es **estática**: no necesita servidor propio ni base de datos obligatoria. Se publica en cualquier hosting HTTPS y la base principal sigue siendo IndexedDB en cada dispositivo. Supabase y las APIs son servicios externos opcionales.

---

## 0. Antes de publicar

Completa en **Ajustes**:

- Negocio: nombre, RUC, dirección, teléfono, WhatsApp y horario.
- Marca: logo, sello, colores EG/FG, tema y tema por temporada.
- Operación: marcas, tiendas, accesorios, medios de pago, QR estático de Yape, diagnóstico, garantía, abandono, alertas por días hábiles (con feriados del Perú editables) y temas por temporada.
- Correlativos: si vienes de papel/Excel, coloca el **siguiente número real** de cada serie (EG, FG, EQ, V).
- Documentos: términos, acta, nota legal, garantía y abandono (revísalos con tu contador/abogado).
- Descarga un **respaldo JSON** desde Ajustes → Datos antes de tocar producción.

Genera el build:

```bash
npm install
npm run typecheck
npm run build
```

El resultado queda en `dist/`.

---

## 1. Base de datos en Supabase

Supabase se usa para:

- Sincronizar el mismo taller entre celular y PC.
- Permitir que el QR de seguimiento funcione en el teléfono de un cliente.
- Mantener una copia en la nube de clientes, equipos, órdenes, ventas y caja.

### 1.1 Crear el proyecto

1. Entra a [supabase.com](https://supabase.com) y crea una cuenta.
2. **New project**:
   - Nombre: `servitec-rj` (o el de tu taller).
   - Región: la más cercana al Perú (**South America (São Paulo)** suele ser la mejor).
   - Guarda la contraseña de la base de datos en un lugar seguro.
3. Espera a que termine el aprovisionamiento.

### 1.2 Ejecutar el esquema

1. En el proyecto, abre **SQL Editor → New query**.
2. Copia todo el contenido de [`supabase/schema.sql`](../supabase/schema.sql), o descárgalo desde **Ajustes → Integraciones → Descargar SQL**.
3. Pega y pulsa **Run**.
4. Verifica en **Table Editor** que existan:
   - `shops`
   - `shop_members`
   - `shop_devices`
   - `device_pairings`
   - `sync_rows`
   - `shop_counters`

El script crea tablas, índices, RLS y las funciones:

- `get_or_create_shop(...)`: vincula la cuenta con su taller.
- `public_track(token)`: devuelve solo el estado público del servicio para el QR del cliente.
- `public_track_code(code)`: lo mismo usando el código corto de 8 caracteres.
- `public_ticket_code(code)`: ticket Carta vigente o estado de abandono/cierre.
- `public_ticket_verify(code, documento)`: valida DNI/RUC para habilitar el PDF.
- `claim_folio(...)`: reserva un correlativo atómico por taller para evitar que dos navegadores usen el mismo número.
- `create_device_pairing(...)`, `redeem_device_pairing(...)`, `list_shop_devices()`, `revoke_shop_device(...)`: invitaciones QR, vinculación y revocación de dispositivos.
- `is_shop_admin(...)`: control de permisos para `owner`/`admin` frente a `technician`.
- `sync_rows_lww_guard()`: trigger que ignora actualizaciones atrasadas y evita que un navegador con datos viejos pise el branding nuevo.

> Si ya tenías el proyecto, ejecuta `supabase/migrations/20270102_access_devices_roles.sql` o vuelve a ejecutar `schema.sql` completo.

También agrega `sync_rows` a la publicación Realtime. **Si ya tenías el esquema ejecutado**, vuelve a ejecutar `schema.sql` completo: es idempotente y actualiza las funciones/tablas nuevas.

### 1.3 Activar autenticación por correo

1. Ve a **Authentication → Sign In / Providers → Email**.
2. Activa **Email provider**.
3. Decide:
   - **Confirm email activado** (recomendado en producción): el usuario debe confirmar el correo antes de entrar.
   - **Confirm email desactivado**: permite crear la cuenta y entrar de inmediato; útil para la puesta en marcha.
4. En **Authentication → URL Configuration**, coloca tu dominio final en **Site URL** (por ejemplo `https://taller.tudominio.com`). No se usa OAuth ni enlaces mágicos, pero Supabase lo emplea en correos de confirmación/recuperación.
5. Activa **Authentication → Sign In / Providers → Anonymous Sign-Ins**. Los dispositivos vinculados por QR usan una sesión técnica anónima; no es una cuenta con correo y se puede revocar.

### 1.4 Obtener credenciales públicas

En **Project Settings → API**:

- **Project URL**: `https://xxxxxxxx.supabase.co`
- **anon public key** o **publishable key**: clave pública.

> Usa únicamente la **anon/publishable key**. **Nunca** pegues la `service_role` en la aplicación ni en el navegador: esa clave omite RLS.

Además, para que un dispositivo nuevo pueda mostrar “Mi cuenta” sin pedir primero la configuración, declara en Netlify → Environment variables y vuelve a desplegar:

```
VITE_SUPABASE_URL      = https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY = tu-anon-key
# Opcional si la cuenta administra varios talleres:
VITE_SUPABASE_SHOP_ID  = uuid-del-taller
```

La `anon key` es pública por diseño; la seguridad está en RLS.

### 1.5 Conectar la app

En la app:

1. **Ajustes → Integraciones → Sincronización en la nube (Supabase)**.
2. Pega **URL del proyecto** y **anon key**.
3. Escribe el correo y la contraseña del taller.
4. Pulsa **Crear cuenta** o **Conectar**.
5. El sistema crea el taller y guarda el **ID del taller**.
6. Pulsa **Sincronizar ahora** o espera la sincronización automática.

La configuración de Supabase no se escribe en el espejo (por seguridad). En un segundo dispositivo se usa la configuración fija del despliegue o el QR de **Ajustes → Dispositivos**; después se inicia sesión con la misma cuenta del taller y se crea un PIN local. El resto de datos se descarga.

> **Tiempo real:** Realtime Broadcast avisa a los demás navegadores después de cada push; además hay polling cada 15 s, sincronización al volver a la pestaña y push inmediato al detectar un cambio local. Los cambios de color/configuración y las órdenes nuevas deben verse en segundos.
>
> **Branding:** si un equipo tiene una edición local pendiente, la sube antes de aplicar la nube. Si no hay edición pendiente, la configuración de la nube manda. El trigger `sync_rows_lww_guard` evita que un equipo con datos atrasados pise un cambio más nuevo.
>
> **Correlativos:** al crear una orden o venta con nube conectada, la app reserva el número con `claim_folio` en Supabase. Dos navegadores ya no reciben el mismo folio. Si `claim_folio` no existe, no hay sesión o falla la red, la recepción se guarda con el contador local y muestra una advertencia; ejecuta `schema.sql` para recuperar la reserva atómica. Sin conexión, se usa el contador local y existe riesgo de duplicado si dos equipos crean órdenes offline al mismo tiempo.

### 2.0 Enlaces cortos de seguimiento

La app puede compartir `https://tu-dominio/s/AB12CD` en lugar del enlace largo con UUID y credenciales de Supabase.

1. Vuelve a ejecutar `schema.sql` para crear `public_track_code`.
2. Configura en **Netlify → Environment variables**:

```text
SUPABASE_URL      = https://TU-PROYECTO.supabase.co
SUPABASE_ANON_KEY = tu-anon-key
```

3. Despliega con Functions (Git o Netlify CLI). El archivo
   [`netlify/functions/track.mjs`](../netlify/functions/track.mjs) y la redirección
   `/s/:code` de [`netlify.toml`](../netlify.toml) ya están incluidos.
   `/s/CODIGO` redirige a la app React; la app consulta `track.mjs?format=json` y muestra la misma pantalla que el enlace largo.
4. En **Ajustes → Integraciones → URL base para enlaces cortos**, escribe el dominio:
   `https://tu-dominio` (sin `/` final).
5. Prueba una orden nueva o abre una existente: el QR y WhatsApp deben mostrar `/s/CODIGO`.

Si dejas la URL base vacía, la app mantiene el enlace largo anterior. Netlify Drop no publica Functions; usa Git o Netlify CLI.

### 2.0.1 Ticket de recepción público

- Vuelve a ejecutar `schema.sql` para crear `public_ticket_code` y `public_ticket_verify`.
- El enlace `/t/CODIGO` usa la función `netlify/functions/ticket.mjs`; requiere las mismas variables `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
- Solo las órdenes nuevas tienen ticket público y snapshot de términos/abandono.
- Para descargar el PDF se valida el DNI/RUC registrado; el PDF se genera en el navegador.
- A los 30 días calendario el ticket completo vence y se muestra el aviso de abandono con su PDF.
- El abandono es automático, con alerta desde 7 días antes; la entrega queda bloqueada y se puede habilitar como excepción con motivo.
- La protección contra capturas es un disuasivo del navegador; no impide capturas del sistema operativo, de otro dispositivo o del PDF descargado.

> La **cuenta del taller en Supabase** es la identidad principal. El **PIN local** solo desbloquea un dispositivo autorizado y permite trabajar sin internet. La antigua **cuenta local** sigue disponible en equipos heredados, pero ya no hace falta crear una por celular.

### 1.6 Probar la sincronización

1. Crea una orden de prueba en la PC.
2. Pulsa **Sincronizar ahora**.
3. En Supabase → **Table Editor → sync_rows**, deberías ver filas con `entity = orders`, `clients`, etc.
4. Abre una ventana de incógnito o el celular, instala/abre la app, configura la misma URL/key y la misma cuenta.
5. Inicia sesión y sincroniza: deben aparecer los mismos datos.
6. Prueba el **QR de seguimiento** desde otro teléfono, con datos móviles. Debe abrir la página pública con el estado de la orden.

### 1.7 Seguridad y backups

- RLS ya está configurado: cada cuenta solo ve su taller.
- Mantén **Confirm email** activo si el sistema estará expuesto en internet.
- No compartas la contraseña de la base de datos ni la `service_role`.
- Descarga un **respaldo JSON** desde Ajustes → Datos cada semana (o después de cada cierre importante).
- Si tu plan de Supabase lo permite, activa **Point-in-Time Recovery / backups**.
- Prueba una restauración en un navegador de prueba antes de confiar en el respaldo.
- Si atiendes varios talleres, lo más ordenado es **un proyecto Supabase por taller**. El esquema soporta varios talleres por proyecto con `shop_id`, pero separar proyectos simplifica facturación, límites y soporte.

### 1.8 Límites y costos

- El plan gratuito de Supabase tiene límites de base de datos, almacenamiento y usuarios. Para un taller con operación real es recomendable un plan pago pequeño.
- El **anon key** es público por diseño: la seguridad depende de RLS. No lo cambies por una clave secreta.
- Si conectas el QR público, la `anon key` viaja dentro del enlace del QR (codificada). Solo puede ejecutar `public_track` y leer lo que permita RLS. Rota la clave si sospechas abuso.

---

## 2. API de consulta DNI / RUC

La app funciona sin API: si no está configurada, el cliente se escribe manualmente. La API solo ahorra tiempo y reduce errores.

### 2.1 Requisitos que debe cumplir el proveedor

- Llamada desde el navegador (la app es una PWA).
- **CORS habilitado** para tu dominio, o un proxy propio.
- Respuesta JSON con nombres/razón social.
- Token o clave de API.

### 2.2 Opciones conocidas

**A. apiperu.dev**

- Proveedor en la app: **apiperu.dev (POST + Bearer)**.
- URL DNI: `https://apiperu.dev/api/dni`
- URL RUC: `https://apiperu.dev/api/ruc`
- Token: el que entrega el proveedor.
- La app hace `POST` con `{ "dni": "..." }` o `{ "ruc": "..." }` y cabecera `Authorization: Bearer TOKEN`.

**B. apisperu.com**

- Proveedor en la app: **apisperu.com (GET + token)**.
- URL DNI: `https://dniruc.apisperu.com/api/v1/dni/{dni}?token={token}`
- URL RUC: `https://dniruc.apisperu.com/api/v1/ruc/{ruc}?token={token}`
- La app reemplaza `{dni}`/`{ruc}` y `{token}`.

**C. Decolecta**

- Proveedor en la app: **Decolecta (GET + Bearer)**.
- URL DNI: `https://api.decolecta.com/v1/reniec/dni?numero={dni}`
- URL RUC: `https://api.decolecta.com/v1/sunat/ruc?numero={ruc}`
- Token: API key de tu cuenta de [Decolecta](https://decolecta.com).
- La app envía `Authorization: Bearer TOKEN`.
- La respuesta de RENIEC (`first_name`, `first_last_name`, `second_last_name`, `full_name`) y de SUNAT (`razon_social`, `direccion`) ya está soportada.

**D. API propia o proxy**

- Proveedor: **Personalizado / proxy**.
- Si la URL incluye `{dni}` o `{ruc}`, se hace `GET`; si no, se hace `POST` con `{ dni, documento }` o `{ ruc, documento }`.
- Si hay token y la URL **no** contiene `{token}`, se envía `Authorization: Bearer TOKEN`.
- El proxy puede entregar el token desde una variable de entorno, sin exponerlo en el navegador.

### 2.3 Configurar en la app

1. **Ajustes → Integraciones → Consulta de DNI y RUC**.
2. Activa **DNI** y/o **RUC**.
3. Elige proveedor.
4. Verifica la URL y pega el token.
5. Escribe un documento real en **Probar con documento** y pulsa **Probar**.
6. Si devuelve nombre y dirección, pulsa **Guardar cambios**.

Comportamiento:

- Si el documento tiene **8 dígitos** y no existe en la base local, consulta la API de DNI.
- Si tiene **11 dígitos**, valida RUC (inicia 10/20 y dígito verificador) y consulta la API de RUC.
- Si el cliente ya existe localmente, **no gasta API**.
- Si no hay internet o la API falla, se puede continuar manualmente.

### 2.4 Proxy para Decolecta (si el navegador bloquea CORS)

Primero prueba **Decolecta directo** desde la app. Si aparece un error de CORS, usa el proxy incluido en el proyecto.

El archivo [`netlify/functions/decolecta.mjs`](../netlify/functions/decolecta.mjs) ya está creado. La función:

- Recibe `tipo=dni` o `tipo=ruc` y `numero`.
- Llama a `api.decolecta.com` con la API key guardada en Netlify.
- Devuelve el JSON con cabeceras CORS.
- Nunca expone la API key en el navegador.

> La carpeta `netlify/` va en la **raíz del proyecto**, al mismo nivel que `dist/`, `package.json` y `netlify.toml`. **No la copies dentro de `dist/`**: se publicaría como archivo estático y no se ejecutaría como Function. Netlify Drop solo publica archivos estáticos; para Functions usa Git o Netlify CLI.

Configura en **Netlify → Site configuration → Environment variables**:

```text
DECOLECTA_API_KEY = tu-api-key-de-decolecta
ALLOWED_ORIGIN    = https://tu-sitio.netlify.app
```

`ALLOWED_ORIGIN` es opcional; si lo omites, el proxy permite cualquier origen. Si usas dominio propio, colócalo exacto, con `https://` y sin barra final.

Después:

1. Vuelve a desplegar el sitio **con Git o Netlify CLI**, no con Netlify Drop: Drop no publica Functions.
2. En la app: **Ajustes → Integraciones → Consulta de DNI y RUC**.
3. Proveedor: **Personalizado / proxy**.
4. URL DNI:

```text
https://TU-SITIO.netlify.app/.netlify/functions/decolecta?tipo=dni&numero={dni}
```

5. URL RUC:

```text
https://TU-SITIO.netlify.app/.netlify/functions/decolecta?tipo=ruc&numero={ruc}
```

6. Token: **vacío**.
7. Prueba con un DNI y un RUC reales.

#### Desplegar Functions si publicaste con Netlify Drop

Netlify Drop solo publica archivos estáticos. Para publicar `netlify/functions/decolecta.mjs`:

**Opción Git (recomendada):**

1. Sube el proyecto a GitHub.
2. En Netlify, entra al sitio existente → **Site configuration → Build & deploy → Continuous deployment**.
3. Vincula el repositorio; Netlify leerá [`netlify.toml`](../netlify.toml) y publicará la función.
4. Configura las variables de entorno y vuelve a desplegar.

**Opción Netlify CLI:**

```powershell
npm install -g netlify-cli
netlify login
netlify link
netlify env:set DECOLECTA_API_KEY "tu-api-key"
netlify env:set ALLOWED_ORIGIN "https://tu-sitio.netlify.app"
npm run build
netlify deploy --prod --dir=dist --functions=netlify/functions
```

> Si `netlify` no se reconoce, cierra y abre PowerShell, o usa `npx netlify-cli` en lugar de `netlify`.

Después abre esta URL para comprobar la función:

```text
https://TU-SITIO.netlify.app/.netlify/functions/decolecta?tipo=dni&numero=46027897
```

Debe devolver JSON. Si devuelve 404, la función no se publicó; si devuelve 500, revisa `DECOLECTA_API_KEY`.

#### Si Decolecta directo funciona

No necesitas proxy:

- Proveedor: **Decolecta (GET + Bearer)**.
- Token: tu API key.
- URLs por defecto de RENIEC y SUNAT.

La app envía `Authorization: Bearer` y ya entiende los campos `full_name`, `first_name`, `first_last_name`, `second_last_name`, `razon_social` y `direccion`.

### 2.5 Diagnóstico de errores de API

| Mensaje / síntoma | Causa probable | Solución |
|---|---|---|
| `401` / `403` | Token inválido o sin permisos | Revisa el token y el plan del proveedor |
| `404` | Documento no encontrado | Verifica el número o prueba otro |
| `No se pudo conectar... CORS` | El proveedor no permite tu dominio | Usa proxy o cambia de proveedor |
| `La consulta tardó demasiado` | API lenta o sin red | Reintenta; revisa internet |
| No autocompleta | Documento no tiene 8/11 dígitos o ya existe local | Revisa longitud o busca al cliente |
| RUC inválido | No inicia 10/20 o dígito verificador incorrecto | Corrige el RUC |

> Los tokens de DNI/RUC se guardan en la configuración del taller y se sincronizan a Supabase. Usa claves restringidas y rótalas si las compartes.

---

## 3. Publicar la PWA

### 3.1 Opción Netlify

#### Ruta rápida: Netlify Drop (sin build remoto)

Es la forma con menos riesgo si ya tienes `dist/` generado. No ejecuta npm/pnpm en Netlify.

1. Genera el build actualizado:
   ```bash
   npm run build
   ```
2. Abre [app.netlify.com/drop](https://app.netlify.com/drop) e inicia sesión.
3. Arrastra **la carpeta `dist`** (no la carpeta del proyecto).
4. Espera a que termine el deploy y abre la URL `https://algo.netlify.app`.
5. Antes de instalar la PWA:
   - **Site configuration → General → Change site name** para fijar un nombre estable.
   - **Domain management → Add a domain** si usarás dominio propio. Configura DNS y espera el HTTPS.
6. Vuelve a abrir la URL final y prueba la app.

Para actualizar: `npm run build` y arrastra de nuevo `dist` en **Deploys**.

#### Ruta con GitHub (auto deploy)

El proyecto incluye [`netlify.toml`](../netlify.toml) con:

- Build: `npm run build`
- Publish: `dist`
- Node 22
- Cache headers para `sw.js` y assets

1. Sube el proyecto a GitHub (sin `node_modules/` ni `dist/`; ya están en `.gitignore`).
2. Netlify → **Add new site → Import an existing project** → GitHub.
3. Selecciona el repositorio.
4. Verifica que Netlify haya leído `netlify.toml` y despliega.
5. Netlify instalará con npm usando `package-lock.json` y ejecutará el build.

> El proyecto usa npm por defecto. No subas `pnpm-lock.yaml`; si existe en el repositorio, elimínalo con `git rm pnpm-lock.yaml`.


### 3.2 Opción Vercel

1. Importa el repositorio.
2. Framework preset: **Vite**.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Deploy.

### 3.3 Opción Cloudflare Pages

- Build command: `npm run build`
- Build output directory: `dist`
- Node 20 o superior.

### 3.4 Opción VPS / Nginx

```nginx
server {
    listen 443 ssl;
    server_name taller.tudominio.com;

    root /var/www/servitec/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location = /sw.js {
        add_header Cache-Control "no-cache";
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    types {
        application/manifest+json webmanifest;
    }
}
```

- La app usa `HashRouter`, por lo que las rutas internas van después del `#` y no requieren rewrites especiales.
- **HTTPS es obligatorio** para instalar la PWA, usar la cámara y el service worker.
- Publica en la **raíz del dominio** (o un subdominio). Si usas una subcarpeta, hay que ajustar `base` en `vite.config.ts` y las rutas de iconos/manifest.

### 3.5 Primer arranque en producción

> **Los datos de IndexedDB son por origen.** Lo que registraste en `http://localhost:5173` no aparece en `https://tudominio.com`. Antes de publicar, exporta un respaldo JSON desde Ajustes → Datos y restáuralo en el dominio de producción. Si ya usas Supabase, también puedes sincronizar desde el equipo local y luego iniciar sesión/sincronizar en producción.
>
> Los tickets impresos con enlaces `localhost` o `127.0.0.1` no funcionarán en producción. Vuelve a imprimir los tickets después de fijar el dominio final.

1. Abre la URL con HTTPS.
2. En el primer arranque, crea la **cuenta de administrador** (correo + contraseña).
3. Guarda el **código de recuperación** de 16 caracteres. Se muestra una sola vez; sin él no se puede recuperar la contraseña.
4. Configura el bloqueo por inactividad en **Ajustes → Seguridad** (15 minutos por defecto).
2. Verifica que cargue sin errores de consola.
3. Instala como PWA (icono de instalar en Chrome/Edge, o “Agregar a pantalla de inicio”).
4. Registra una recepción real de prueba.
5. Imprime ticket 80 mm, 58 mm y Carta.
6. Escanea el QR de seguimiento desde otro teléfono.
7. Descarga un respaldo JSON.
8. Desactiva la red y recarga: la app debe seguir abriendo (offline).

### 3.6 Actualizaciones

- Vuelve a desplegar `dist` después de cada cambio.
- La PWA usa modo **prompt**: cuando detecta una versión nueva muestra un aviso con **Actualizar ahora** y **Más tarde**. No se recarga sola durante una recepción, pago o firma.
- Si no ves el aviso, cierra y vuelve a abrir la PWA; el service worker comprueba la nueva versión al iniciar y al recuperar foco.
- Antes de actualizar, descarga un respaldo.

---

## 4. Checklist de salida a producción

- [ ] Datos del taller, RUC, dirección, teléfono y horario correctos.
- [ ] Cuenta de administrador creada y código de recuperación guardado.
- [ ] Bloqueo por inactividad configurado.
- [ ] Logo y sello cargados.
- [ ] Colores EG/FG y tema definidos.
- [ ] Correlativos ajustados al último número usado.
- [ ] Diagnóstico, garantía y abandono configurados.
- [ ] Plazos de alerta y feriados revisados (sábado/domingo no cuentan como hábiles).
- [ ] Tema por temporada revisado: fechas, aniversario y modo automático/manual.
- [ ] Enlace corto `/s/CODIGO` probado con la función `track` y `public_track_code`.
- [ ] Flujo de cancelación y constancia revisado con el personal.
- [ ] Ticket público `/t/CODIGO` probado antes y después de los 30 días, con descarga PDF y DNI/RUC.
- [ ] Alerta de abandono a 7 días y entrega excepcional revisadas con el personal.
- [ ] Términos y nota legal revisados.
- [ ] Medios de pago y catálogos cargados.
- [ ] QR estático de Yape cargado y probado en Registrar pago.
- [ ] Aviso de nueva versión de la PWA probado con un despliegue de prueba.
- [ ] Rechazo de garantía probado con 3–6 fotos, firma, Word/PDF y vinculación FG.
- [ ] API DNI/RUC probada con documentos reales.
- [ ] Supabase creado, SQL ejecutado y RLS activo.
- [ ] Cuenta del taller creada y sincronización probada en dos dispositivos.
- [ ] QR de seguimiento probado desde un teléfono con datos móviles.
- [ ] Ticket 80/58/Carta probado en las impresoras reales.
- [ ] Firma digital y opción de firma manual verificadas.
- [ ] Respaldo JSON descargado y restauración probada en un navegador de prueba.
- [ ] Contraseñas y tokens guardados en un gestor seguro.
- [ ] Personal capacitado en recepción, cierre y respaldo.

---

## 5. Operación y mantenimiento

- **Diario:** cierre de caja y revisión de órdenes listas.
- **Semanal:** respaldo JSON y revisión de saldos por cobrar.
- **Mensual:** estado de resultados, inventario, stock bajo y revisión de gastos.
- **Trimestral:** probar restauración de respaldo y revisar accesos/tokens.
- **Antes de cada actualización:** respaldo y prueba en un dispositivo de prueba.

---

## 6. Problemas frecuentes

**La PWA no se instala**
- Debe estar en HTTPS.
- El manifest debe cargar (`/manifest.webmanifest`).
- El service worker debe estar activo.
- En iOS, usar Safari → Compartir → Agregar a pantalla de inicio.

**Olvidé la contraseña**
- En `/login` pulsa **¿Olvidaste tu contraseña?** y usa el código de recuperación de 16 caracteres.
- Si no guardaste el código, no hay recuperación local; la cuenta y los datos quedan inaccesibles.
- La cuenta es local a cada origen: en otro dominio o dispositivo hay que crear/recuperar su propio acceso. Los datos se sincronizan con Supabase; la contraseña no.

**El QR de seguimiento dice “No encontramos esta orden”**
- La nube no está configurada o la orden aún no se sincronizó.
- El token del QR pertenece a otra instalación.
- Ejecuta el SQL y pulsa **Sincronizar ahora**.
- Sin Supabase, el seguimiento solo funciona en el dispositivo del taller.

**Error de sincronización**
- `Inicia sesión`: vuelve a conectar con correo/contraseña.
- `La sincronización está desactivada`: activa el interruptor y guarda.
- `Configura la URL y la anon key`: revisa las credenciales.
- `El identificador de taller ya está en uso`: usa la cuenta correcta o crea otro proyecto.

**Correlativos duplicados**
- Vuelve a ejecutar `supabase/schema.sql`; debe existir `shop_counters` y la función `claim_folio`.
- La app debe estar conectada a Supabase y con sesión iniciada al crear la orden.
- Sin internet se usa el contador local: evita crear órdenes en dos equipos offline a la vez.
- Los folios duplicados creados antes de esta corrección no se renumeran solos; revisa/elimina los de prueba manualmente.

**La API no autocompleta**
- Revisa longitud del documento, token, CORS y conexión.
- Prueba desde **Ajustes → Integraciones → Probar**.
- Si el proveedor no permite CORS, usa un proxy.

**El respaldo no restaura**
- Debe ser un JSON exportado por esta app (`app: "servitec-rj"`).
- No edites el archivo manualmente.
- Prueba primero en un navegador/perfil distinto.

---

## 7. Enlaces útiles

- [README general](../README.md)
- [Esquema Supabase](../supabase/schema.sql)
- [Script de arranque](../start.cmd)
