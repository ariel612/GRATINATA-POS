# Seguridad de la base de datos (QA #4)

> Pasos vigentes para cerrar la base: [SEGURIDAD_PASOS.md](SEGURIDAD_PASOS.md).

> **Estado:** solo documentación. Este PR **no** cambia las reglas de Firebase ni la configuración del proyecto.
> Antes de tocar nada, revisa las reglas actuales en la consola de Firebase (Realtime Database → Reglas).

## El problema

- La app entra a Firebase con **login anónimo** (`signInAnonymously`), así que cualquier visitante obtiene `auth != null`.
- Si las reglas son `{".read": "auth != null", ".write": "auth != null"}` (las que sugiere el aviso dentro de la app),
  **cualquier persona en internet** puede abrir una sesión anónima con la config pública y leer o escribir toda la base:
  ventas, clientes (teléfono y dirección), usuarios con el hash del PIN y cierres.
- El PIN se valida solo en el navegador. Cada hash es `sha256(pin + ':' + idUsuario)` y un PIN de 4 dígitos son 10.000
  combinaciones, así que se rompe en milisegundos si alguien tiene los hashes.

## Qué hacer, de menor a mayor esfuerzo

### 1. Firebase App Check (sin cambiar reglas)

Con App Check solo esta web (con su clave de reCAPTCHA) puede usar la base. Es la mejora más grande con menos trabajo:

1. Consola de Firebase → App Check → registrar la app web con **reCAPTCHA Enterprise** o v3.
2. En el código, después de `initializeApp`, inicializar App Check con la clave del sitio:
   `initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(SITE_KEY), isTokenAutoRefreshEnabled: true })`
   (en `src/data/firebase.ts`, importando `firebase/app-check` de forma dinámica como los demás módulos).
3. Mirar las métricas unos días en modo "no aplicar" y luego **activar la aplicación** para Realtime Database.

### 2. Reglas por ruta (ejemplo en `database.rules.example.json`)

El ejemplo mantiene funcionando la app actual, porque sigue usando sesión anónima, pero achica lo que se puede hacer:

- todo lo que no está listado queda cerrado (`".read": false, ".write": false` en la raíz);
- `historico` (importado desde Fudo) queda **de solo lectura**;
- las órdenes deben tener `num`, `ts`, `type` y `status` válidos. Además, `disc` debe estar entre 0 y 100, `fee` no puede
  ser negativo y la cantidad de un ítem tiene que ser mayor que 0;
- `counter` tiene que ser numérico.

**No reemplaza a App Check ni al punto 3**: alguien con una sesión anónima todavía puede leer clientes y ventas.
Antes de publicarlo, pruébalo en el **simulador de reglas** de la consola y en un proyecto de staging. Tiene que
seguir funcionando: crear pedidos, cobrar, dividir cuentas, cerrar el día y el histórico Fudo.

### 3. Login real con roles (requiere backend)

1. Una Cloud Function `loginWithPin(pin)` valida el PIN en el servidor y devuelve un **custom token** con el claim
   `role` (`admin`, `caja` o `cocina`).
2. La app usa `signInWithCustomToken` en vez de `signInAnonymously`.
3. Las reglas pasan a usar `auth.token.role`. Por ejemplo, `cfg7/users` solo lo escribe `admin`, `customers` no lo lee
   `cocina` y `closings` solo lo escribe `admin`.
4. Los hashes de PIN dejan de estar en `cfg7/users` y en el código (`DEF_USERS`).

### 4. Límite de intentos de PIN

Bloquear unos minutos después de N PIN incorrectos. En el cliente solo frena al usuario casual; la protección real va
en la Cloud Function del punto 3.

## Qué cambió en este PR relacionado con seguridad

- Nada en reglas ni en autenticación.
- Los tests e2e bloquean cualquier host que no sea `127.0.0.1` y compilan la app con `VITE_FORCE_LOCAL=1`, así que
  **nunca** se conectan a la base de producción.
