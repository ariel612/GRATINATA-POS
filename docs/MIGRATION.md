# Migración: de un `index.html` único a Vite + TypeScript

Este documento explica qué cambió, qué **no** cambió y cómo volver atrás si algo falla.

## Por qué

El POS era un único `index.html` de unos 138 KB: unas 170 líneas de CSS, unas 840 líneas de JavaScript con estado
global y un `switch` de unas 80 acciones. Funcionaba, pero cualquier cambio era riesgoso y nada estaba probado.
Ahora es un proyecto con módulos tipados, tests automáticos y deploy por CI. La lógica de negocio es la misma.

## Cómo se hizo (sin reescribir desde cero)

1. **Red de seguridad primero.** Tests Playwright de caracterización contra el `index.html` original: login,
   mostrador con extras, descuento y cobro mixto con vuelto, mesas con cuenta dividida, delivery, cocina, cierre del
   día, administración y las 14 pantallas. También capturas de referencia. Todo en verde sobre el original antes de
   tocar código.
2. **Vite + CSS separado**, con el JS todavía en un solo archivo. Los mismos tests en verde.
3. **División en módulos ES** con un codemod (`tools/split-legacy.cjs`, usa el compilador de TypeScript). Cada función
   va a su módulo y los imports se calculan solos. Las variables globales `let` pasan a `RT`
   (`src/core/runtime.ts`) y los listeners quedan en `src/main.ts`, en el mismo orden.
4. **TypeScript estricto** en todo el código. Los tipos de `src/core/types.ts` describen el contrato con Firebase.
5. **El `switch` de acciones** pasa a ser un registro de handlers por pantalla (`tools/split-actions.cjs`).
6. **Tests unitarios** (Vitest) de la lógica pura: totales, pagos, estadísticas, permisos, búsqueda y PIN.
7. **Service worker** generado desde el build y CI/CD con GitHub Actions.
8. **Arreglos del reporte QA**, cada uno con su test escrito antes del arreglo (`tests/e2e/known-bugs.spec.ts`).

## Lo que NO cambia (compatibilidad de datos)

Un equipo que actualiza conserva sus datos y sus pedidos pendientes de subir. También se puede volver a la versión
anterior sin migrar nada.

- **Rutas de Firebase:** `orders/`, `tickets/`, `cfg7/{menu,users,tables,mods,riders,zones}`, `closings/`,
  `closing_orders/`, `counter`, `customers/` y `historico/{año}`. Los campos tienen los mismos nombres y la misma forma.
- **Claves de localStorage:** `gpos7`, `gpos7_cfg`, `gpos_user`, `gpos_outbox`, `gpos_cache_*`, `gpos_ln`,
  `gpos_wa` y `gpos_dev`.
- **Hash del PIN:** `sha256(pin + ':' + idUsuario)`.
- **Modo offline:** cola de cambios, caché y paso a modo local si Firebase no responde en 10 s.
- **Firebase SDK:** la misma versión (10.12.0). Antes venía del CDN de Google; ahora va dentro del build, en un archivo
  aparte que se carga solo cuando se necesita.

### Datos nuevos (compatibles hacia atrás)

- Los ítems de las comandas (`tickets/<id>/items/<n>`) guardan `ik`, la clave del ítem en la orden, y `canceled` cuando
  se cancela un producto ya enviado (QA #2). La versión anterior ignora esos campos.

## Comportamiento que sí cambia (bugs del reporte QA)

| #   | Antes                                                        | Ahora                                                          |
| --- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| 1   | Cancelar o descontar tras un pago parcial dejaba sobrepago   | Se bloquea si el total queda bajo lo ya pagado                 |
| 2   | Cocina no se enteraba de un producto cancelado               | Aparece tachado como CANCELADO en el KDS y se imprime "ANULAR" |
| 3   | Se podía repetir un PIN (y el usuario nuevo no podía entrar) | Se rechaza un PIN que ya usa otro usuario                      |
| 4   | —                                                            | Solo documentación: [SECURITY.md](SECURITY.md)                 |
| 5   | Abrir el cobro enviaba la comanda aunque se cancelara        | La comanda se envía al confirmar el cobro                      |
| 6   | Producto con precio vacío quedaba en $0                      | Se pide el precio                                              |
| 7   | −5000 se tomaba como 5000                                    | Montos negativos o con letras se rechazan                      |
| 8   | La búsqueda distinguía acentos y no buscaba por categoría    | Ignora acentos y busca también por categoría                   |
| 9   | El PIN solo se ingresaba con clics                           | También con el teclado (números, ⌫ = Backspace, C = Escape)    |
| 10  | "Zona de envío" sin asterisco y aviso en inglés              | Con asterisco y aviso en español                               |
| 11  | Botones de ícono sin nombre accesible                        | Con `aria-label`                                               |
| 12  | En móvil se cortaba el último ícono de la barra              | Caben todos a 390 px                                           |
| 13  | "Cancelar" junto a "Cancelar producto" en el mismo modal     | "Volver"                                                       |

## Deploy

1. **Antes de hacer merge**, en GitHub → _Settings → Pages → Build and deployment_, cambiar **Source** a
   **GitHub Actions**. Hoy Pages publica la raíz de `main` tal cual. Con este cambio, la raíz tiene un `index.html`
   que necesita compilarse, así que sin el cambio de configuración el sitio publicado no cargaría.
2. Hacer merge. El workflow `pages.yml` compila y publica `dist/`.
3. Abrir la app en un equipo y comprobar que carga y sincroniza. La primera carga instala el nuevo service worker,
   que reemplaza al anterior.

## Cómo volver atrás

- **Inmediato, sin deploy:** la versión anterior queda publicada en `https://ariel612.github.io/GRATINATA-POS/legacy/`
  y usa los mismos datos.
- **Revertir el PR:** `git revert -m 1 <commit del merge>` y volver Pages a "Deploy from a branch" (`main`, `/`).
  Los datos son compatibles en ambos sentidos.

## Checklist de prueba manual (en el local, antes de usarlo en servicio)

- [ ] Entrar con PIN (clic y teclado). Cerrar sesión.
- [ ] Mostrador: crear pedido, agregar con búsqueda y catálogo, extras, descuento, cobro mixto con vuelto.
- [ ] Mesa: abrir, enviar comanda, dividir en partes iguales, cobrar ambas partes.
- [ ] Delivery: cliente nuevo y guardado, zona, repartidor y WhatsApp, Enviado → Entregado.
- [ ] Cocina: la comanda aparece, avanza de estado y un producto cancelado se ve tachado.
- [ ] Impresión real de comanda, precuenta y ticket.
- [ ] Sin internet: abrir la app, tomar un pedido, volver a conectar y ver que se sube.
- [ ] Dos equipos a la vez: los cambios de uno aparecen en el otro.
- [ ] Cierre del día y "Cierres anteriores"; descargar el respaldo.

## Lo que no se pudo probar en este PR

La sincronización real con Firebase entre varios equipos, porque los tests nunca se conectan a producción. Conviene
probarla en un proyecto Firebase de staging o en el local con la checklist de arriba.
