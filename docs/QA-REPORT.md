# QA Report — Gratinata POS

> **Para el agente que corrige:** este documento lista bugs encontrados con Playwright (Chromium 161, headless) más revisión del código. Cada hallazgo trae: severidad, pasos para reproducir, resultado esperado vs. actual, ubicación en código y fix sugerido. Corrige en orden de severidad. Después de cada fix, vuelve a correr los pasos de reproducción.

## Contexto

| Campo                 | Valor                                                                                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL                   | https://ariel612.github.io/GRATINATA-POS/                                                                                                                                                      |
| Repo probable         | `ariel612/GRATINATA-POS`, archivo único `index.html` (todo el JS va en un solo `<script type="module">`) + `sw.js`                                                                             |
| Versión probada       | `index.html` servido el 2026-12-28, md5 `3eb6a3721d41378afd6e0ec14e482666`. **Los números de línea se refieren a esa versión.** Si el archivo cambió, busca por el fragmento de código citado. |
| Usuario de prueba     | Ariel (admin), con su PIN                                                                                                                                                                        |
| Entorno               | Copia local servida en `127.0.0.1`, con Firebase bloqueado, así que la app corrió en su **modo local** (localStorage). No se escribió nada en la base de datos de producción.                  |
| Viewports             | 1366×850 (escritorio), 390×844 (móvil)                                                                                                                                                         |
| Errores JS en consola | Ninguno en ninguna pantalla (solo los esperados por bloquear Firebase y el service worker)                                                                                                     |

## Resumen

| #   | Severidad | Área           | Título                                                                                                         |
| --- | --------- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | 🔴 Alta   | Cobro / Caja   | Sobrepago silencioso tras un pago parcial, y el cierre de caja queda descuadrado                               |
| 2   | 🔴 Alta   | Cocina         | Cancelar un producto ya enviado no avisa a cocina (KDS sigue mostrándolo)                                      |
| 3   | 🔴 Alta   | Usuarios       | Se permite un PIN duplicado y el nuevo usuario nunca puede entrar                                              |
| 4   | 🔴 Alta   | Seguridad      | Reglas de Firebase `auth != null` + login anónimo = base de datos abierta a cualquiera (no verificado en prod) |
| 5   | 🟠 Media  | Cobro / Cocina | Abrir el modal de cobro o de división envía e imprime la comanda aunque se cancele                             |
| 6   | 🟠 Media  | Productos      | Se crea un producto a $0 si el precio queda vacío                                                              |
| 7   | 🟠 Media  | Validación     | Montos negativos se aceptan en silencio como positivos (−5000 → $5.000)                                        |
| 8   | 🟡 Baja   | Búsqueda       | La búsqueda distingue acentos y no busca por categoría                                                         |
| 9   | 🟡 Baja   | Login          | No se puede escribir el PIN con teclado físico                                                                 |
| 10  | 🟡 Baja   | Delivery       | "Zona de envío" es obligatoria pero no tiene asterisco                                                         |
| 11  | 🟡 Baja   | Accesibilidad  | Botones de solo ícono sin `aria-label`                                                                         |
| 12  | 🟡 Baja   | Móvil          | En la barra superior, el último ícono queda cortado a 390 px                                                   |
| 13  | 🟡 Baja   | UX             | Modal "Cancelar producto": el botón "Cancelar" es ambiguo                                                      |

---

## 1. 🔴 Sobrepago silencioso tras un pago parcial, y el cierre de caja queda descuadrado

**Pasos**

1. Mesas → mesa 7 → 4 personas → agregar 2× MED Margarita ($21.980) y 1× VASO MICHELADA ($1.000). Total $22.980.
2. Dividir cuenta → Partes iguales → 2 → Cobrar 1 parte → pagar $11.490 en efectivo.
3. Cancelar la línea MED Margarita (✕ → motivo → Cancelar producto).
4. Pulsar "Cerrar mesa 7".
5. Ventas → Cierre del día.

**Esperado:** se impide cancelar o descontar por debajo de lo ya pagado, o la app muestra **"Saldo a favor del cliente: $10.490 — devolver"** y registra la devolución.

**Actual**

- El panel muestra Total $1.000, Pagado −$11.490 y Restante $0.
- El modal de cierre dice "Ya pagado en partes: $11.490 de $1.000" / "Pago completo" y deja cerrar.
- En el cierre del día, Total + Propinas = $41.923 + $1.149 = **$43.072**, pero la suma por medio de pago es Débito $20.000 + Efectivo $33.562 = **$53.562**. La diferencia de **$10.490** no aparece en ningún lado.

**Código**

- `index.html:310`: `const remaining=o=>Math.max(0,total(o)-paidSum(o));` recorta a 0 y oculta el saldo negativo.
- `index.html:898-901` (`case'cxi'`): permite cancelar ítems cuando la orden ya tiene `parts`. Solo bloquea `i.paid`, que las partes iguales nunca marcan.
- `index.html:910` (`case'disc'`): pasa lo mismo al aplicar un descuento después de un pago parcial.
- `index.html:526-541` (`renderClose`): no muestra el saldo a favor.

**Fix sugerido**

- Lo mínimo: en `cxi`, en `disc` y en la edición de cantidad (`index.html:896-897`), calcular el total nuevo y, si queda `< paidSum(o)`, bloquear con el toast "Ya se cobró $X; no se puede bajar el total por debajo de lo pagado".
- Lo ideal: permitir el cambio, pero mostrar el saldo a favor en el panel y en `renderClose`, y registrar un pago negativo `{m:'Devolución', a:-X}` para que `stats().byPay` cuadre con el total.
- Agregar un test: total por medio de pago = total + propinas, para cualquier orden cerrada.

Capturas: `shots/45-after-part1.png`, `shots/46-overpaid.png`, `shots/47-overpaid-close.png`, `shots/48-cierre-after-overpay.png`

---

## 2. 🔴 Cancelar un producto ya enviado no avisa a cocina

**Pasos**

1. Crear un pedido con 2× MED Margarita y enviar la comanda.
2. Cancelar MED Margarita (✕ → motivo → Cancelar producto).
3. Ir a Cocina → Comandas.

**Esperado:** la comanda muestra la línea tachada o "CANCELADO", o llega a cocina una comanda de anulación (y se imprime).

**Actual:** el KDS sigue mostrando "2 × MED Margarita" como pendiente, así que la cocina lo prepara igual.

**Código**

- `index.html:337-342` (`sendComanda`): el ticket guarda una **copia** de los ítems en `tickets/<tk>.items` y no queda referencia al `ik` de la orden.
- `index.html:901` (`case'cxi'`, rama de ítem ya enviado): solo marca `orders/<k>/items/<ik>/canceled`. No toca `tickets/` ni imprime nada.

**Fix sugerido**

- Guardar `ik` en cada ítem del ticket (`items:us.map(i=>({ik:i.ik,...}))`).
- Al cancelar un ítem enviado, buscar los tickets con ese `ik` y marcar `tickets/<tk>/items/<idx>/canceled=true`.
- Renderizar esos ítems tachados en el KDS.
- Además, imprimir una comanda corta "❌ ANULAR: 2× MED Margarita · Mesa 7" con `printTicket`.

Captura: `shots/61-kds-after.png` (Mesa 7 sigue con 2 × MED Margarita)

---

## 3. 🔴 Se permite un PIN duplicado y el nuevo usuario nunca puede entrar

**Pasos**

1. Usuarios → Nuevo usuario → nombre "QA Caja", rol Caja, el mismo PIN de Ariel → Crear. Se crea sin aviso.
2. Cerrar sesión y entrar con ese PIN.

**Esperado:** se rechaza con "Ese PIN ya lo usa otro usuario".

**Actual:** se crea, pero el login siempre entra como **Ariel** (el primero que coincide), así que "QA Caja" nunca puede iniciar sesión. Lo mismo pasa con "Cambiar PIN".

**Código**

- `index.html:966-967` (`case'adduser'`) y `index.html:968` (`case'userpin'`): no comprueban si el PIN ya existe.
- `index.html:869` (`tryPin`): devuelve el primer usuario que coincide.

**Fix sugerido:** antes de guardar, comprobar `for (const u of S.cfg.users) if (u.id!==id && await sha(pin+':'+u.id)===u.h) return toast('Ese PIN ya lo usa '+u.name)`. Aplicarlo en `adduser` y en `userpin`.

Captura: `shots/71-users.png`

---

## 4. 🔴 Seguridad: reglas de Firebase y PIN validado solo en el cliente

> No lo verifiqué contra producción, para no tocar datos reales. Sale de la revisión del código. **Confirma las reglas actuales en la consola de Firebase antes de cambiarlas.**

**Evidencia en el código**

- `index.html:201`: la config de Firebase es pública (es normal) y tiene `databaseURL` de RTDB.
- `index.html:217-218`: `signInAnonymously`, así que cualquier visitante obtiene `auth != null`.
- `index.html:368`: el banner indica pegar las reglas `{"rules":{".read":"auth != null",".write":"auth != null"}}`.
- Combinado: **cualquier persona en internet** puede abrir sesión anónima y leer o escribir **toda** la base (ventas, clientes con teléfono y dirección, usuarios con hash de PIN, cierres).
- `index.html:869`: el PIN se valida solo en el navegador. Los hashes `sha(pin+':'+id)` están en la base o en el HTML (`DEF_USERS`, `index.html:195`), y un PIN de 4 dígitos son 10.000 combinaciones, que se rompen offline en milisegundos. Tampoco hay límite de intentos en la pantalla de PIN.

**Fix sugerido** (de menor a mayor esfuerzo)

1. Activar **Firebase App Check** (reCAPTCHA v3/Enterprise) para que solo esta web pueda usar la base.
2. Restringir las reglas por ruta. Por ejemplo, que `cfg7/users` sea de solo lectura para el admin y que `customers` no sea legible en bloque.
3. Hacer el login real: una Cloud Function `loginWithPin(pin)` que valide el PIN en el servidor y devuelva un **custom token** con el claim `role`. Las reglas usan `auth.token.role`. Quitar los hashes del cliente.
4. Agregar un bloqueo temporal tras N PIN incorrectos.

---

## 5. 🟠 Abrir el modal de cobro o de división envía e imprime la comanda aunque se cancele

**Pasos:** pedido con ítems sin enviar → "Cerrar Pedido" (o Dividir cuenta → Cobrar 1 parte) → **Cancelar** el modal.

**Esperado:** no pasa nada hasta confirmar el cobro.

**Actual:** aparece el toast "Comanda enviada a cocina", los ítems quedan `sent:true` y se llama a `printTicket`.

**Código:** `index.html:522` (`openClose`): `if(oItems(o).some(i=>!i.sent&&!i.canceled))sendComanda(k,true);`

**Fix sugerido:** mover esa línea a `finishClose()` y a `finishPart()`, para que corra solo cuando el cobro se confirma. Otra opción es mostrar en el modal el aviso "Hay N productos sin enviar a cocina" con un botón explícito.

---

## 6. 🟠 Se crea un producto a $0 si el precio queda vacío

**Pasos:** Productos → Nuevo producto → nombre "QA Producto sin precio" → precio vacío → Crear.

**Esperado:** el error "Completa nombre, categoría y precio".

**Actual:** se crea con precio **0**.

**Código:** `index.html:963`: `Math.round(+String(r.p).replace(/\D/g,''))`. Como `+''` da `0` y `0>=0` es verdadero, la validación pasa.

**Fix sugerido:** `const raw=String(r.p).trim(); if(!/^\d[\d.]*$/.test(raw)) return toast(...)`. Para permitir un precio 0 a propósito, pedir una confirmación aparte.

Captura: `shots/70-prod-noprice.png`

---

## 7. 🟠 Montos negativos se aceptan en silencio como positivos

**Pasos:** Delivery → Nuevo pedido → Zona "Otro monto" → Costo de envío `-5000` → Crear.

**Actual:** el envío queda en **$5.000**. Pasa lo mismo con "Monto recibido" en el cobro: `-500` se toma como 500.

**Código:** el patrón `String(x).replace(/\D/g,'')` se repite en `addPay` (`index.html:541`), `finishClose` (`index.html:547`), `addprod` (`index.html:963`) y en el costo de envío (`index.html:908`, `921`, `980-981`, `987`); en total hay 18 apariciones de `replace(/\D/g`.

**Fix sugerido:** una función común `parseCLP(str)` que acepte solo dígitos y puntos de miles, rechace `-`, letras y vacío, y devuelva `NaN` en caso de error para mostrar un toast.

---

## 8. 🟡 La búsqueda distingue acentos y no busca por categoría

**Casos**

| Búsqueda    | Resultado                                                                      |
| ----------- | ------------------------------------------------------------------------------ |
| `champinon` | "Sin resultados" (existe "Champiñones")                                        |
| `café`      | "Sin resultados" (existe "CAFE PERSONAL")                                      |
| `pizza`     | "Sin resultados" (existe la categoría PIZZAS; los productos se llaman "MED …") |

**Código:** `index.html:997`: `m.name.toLowerCase().includes(q)`

**Fix sugerido:**

```js
const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const r = S.cfg.menu.filter((m) => !m.out && (norm(m.name).includes(norm(q)) || norm(m.cat).includes(norm(q))));
```

Aplicar lo mismo en la búsqueda de Productos (`index.html:1000`, `t.id==='pq'`).

---

## 9. 🟡 No se puede escribir el PIN con teclado físico

Escribir `12` con el teclado en la pantalla de PIN deja 0 puntos llenos. En tablets con teclado o en PC de caja resulta molesto.

**Código:** el PIN solo se maneja con clics (`index.html:874`, `case'pin'`). El listener de `keydown` (`index.html:1010`) solo atiende Enter en `#ps`.

**Fix sugerido:** en el `keydown` global, cuando `!S.user`, mapear `0-9` a agregar un dígito, `Backspace` a `⌫` y `Escape` a `C`, reutilizando la misma lógica de `case'pin'`.

---

## 10. 🟡 "Zona de envío" es obligatoria pero no tiene asterisco

Teléfono, Nombre y Dirección llevan `*`. "Zona de envío" no lo lleva, pero el formulario falla con el mensaje nativo "Please select an item in the list" (además en inglés). Hay que agregar `*` a la etiqueta y, si es posible, un mensaje propio en español con `setCustomValidity`.

Captura: `shots/51-deliv-created.png`

---

## 11. 🟡 Botones de solo ícono sin `aria-label`

En el HTML no aparece ningún `aria-label`. Algunos botones tienen `title` y otros no, por ejemplo el botón de volver `‹` (`class="ib back" data-act="desel"`) y el de editar `✎`. Hay que agregar `aria-label` a todos los botones `.ib` y a los íconos SVG de la barra superior.

---

## 12. 🟡 En la barra superior, el último ícono queda cortado a 390 px

En móvil, el ícono de Usuarios queda tapado a medias por los botones de la derecha (estado y usuario). La barra se puede desplazar en horizontal, pero no se nota que hay más contenido.

**Fix sugerido:** reducir el ancho de `.ic button` bajo 420 px, ocultar el texto de `.rt .sq`, o agregar un degradado al borde que indique que se puede desplazar.

Captura: `shots/80-m-mostrador.png`

---

## 13. 🟡 Modal "Cancelar producto": el botón "Cancelar" es ambiguo

El modal "CANCELAR MED MARGARITA" tiene los botones **"Cancelar"** y **"Cancelar producto"**. El primero cierra sin hacer nada, pero se puede leer como "cancelar el producto". Conviene renombrarlo "Volver" o "No cancelar".

---

## Lo que funcionó bien (no tocar)

- Login: PIN incorrecto → toast "PIN incorrecto" y se limpian los puntos. ⌫ y C funcionan.
- Mostrador: crear pedido sin cliente, agregar por sugerencia, catálogo con selección múltiple y cantidades, extras (10.990 + 4.500 + 3.000 = 18.490 ✔), descuento 10 % (45.470 → 40.923 ✔).
- Cobro mixto: Débito por encima de lo que falta se rechaza ✔. Débito $20.000 + Efectivo $50.000 → vuelto $29.077 ✔. El cierre del día suma el efectivo neto del vuelto ✔.
- División por productos: "Cobrar $0" queda deshabilitado sin selección ✔. Partes iguales: `0` se corrige a `2` ✔.
- Mesa: personas `-3` se bloquea con validación nativa (min=1) ✔.
- No se puede cerrar un pedido vacío ✔. Hay botón "Eliminar pedido vacío" ✔. No te puedes eliminar a ti mismo ✔.
- **XSS:** se probaron `<img src=x onerror=…>` en el nombre del cliente, `<b>` en la dirección y `"; alert(1)//` en el comentario. Todo queda escapado en la lista, el panel, el historial y el KDS ✔.
- Las 14 pantallas (Restaurante, Cocina, Ventas ×5, Productos ×3, Usuarios ×2) cargan sin errores de JS ✔.
- Móvil: el panel de detalle pasa a pantalla completa con botón de volver ✔.

## No cubierto

- **Modo Firebase real y sincronización entre equipos** (outbox, reconexión, "Esta cuenta cambió en otro equipo"): se evitó a propósito para no escribir en producción. Hay que probarlo en un proyecto Firebase de staging.
- Roles Caja y Cocina con sus PIN reales (desconocidos). Solo se probó Admin.
- Impresión física (`window.print` se reemplazó en las pruebas), "Cerrar día", "Descargar respaldo", CSV, Histórico Fudo con datos.
- Flujo de delivery completo (Pagado → Enviado → Entregado), repartidores y WhatsApp.

## Cómo reproducir con Playwright

Los scripts están en `qa/s/*.js` y el runner en `qa/run.js`. El runner bloquea todo host que no sea `127.0.0.1`, así que no toca producción.

```bash
cd qa/site && python -m http.server 8765 --bind 127.0.0.1 &   # sirve la copia local de index.html
cd qa && NODE_PATH="$(npm root -g)" node run.js s/01login.js --fresh
NODE_PATH="$(npm root -g)" node run.js s/10mesa2.js   # luego 11split.js, 12over.js, 13overclose.js → bug #1
```

El estado (localStorage) se guarda entre corridas en `qa/state.json`. Usa `--fresh` para empezar de cero y `--mobile` para el viewport de 390 px.
