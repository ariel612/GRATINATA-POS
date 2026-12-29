# Pedidos de gratinata.cl en el POS

Estado: **el lado del POS está listo**. La página web todavía manda los pedidos por WhatsApp;
falta conectarla (paso 3, más abajo).

## Cómo funciona

1. El cliente confirma el pedido en gratinata.cl.
2. La página lo manda a una función de Vercel (`/api/pedido`, en el repo PAGINAWEB).
3. La función revisa los datos y lo guarda en Firebase, en `pedidos_web/{id}`, con estado `nuevo`.
4. En el POS (caja y administrador, no cocina) suena un aviso y aparece arriba la franja azul
   **"🌐 1 pedido web por aceptar"**.
5. **Aceptar** crea un pedido normal: delivery queda en _Delivery_ y retiro en _Mostrador_.
   Los precios y el envío los pone el POS con su menú y sus zonas. Después se revisa y se envía la comanda.
   **Rechazar** lo marca como rechazado y abre WhatsApp para avisarle al cliente.

Si dos equipos pulsan Aceptar a la vez, solo uno crea el pedido (transacción en Firebase).

## Probarlo hoy, sin la página

Usuarios → Este equipo → activar **Modo práctica** → **🌐 Simular pedido web**.
Llega un pedido de prueba a `practica/pedidos_web` y se puede aceptar o rechazar como uno real.

## Formato del pedido (lo que manda la página)

```json
{
  "tipo": "delivery",
  "cliente": {
    "name": "Juan Pérez",
    "phone": "+56 9 1234 5678",
    "street": "Av. Urmeneta",
    "number": "612",
    "apt": "",
    "hood": "Centro",
    "ref": "Casa con reja verde"
  },
  "zona": "Centro Limache",
  "envio": 0,
  "items": [
    { "pid": 3, "name": "MED Margarita", "qty": 1, "note": "bien cocida", "ext": ["Extra queso"] },
    { "name": "VASO MICHELADA", "qty": 2 }
  ],
  "total": 12990,
  "pago": "Efectivo",
  "programado": null,
  "cupon": { "code": "PIZZA1229", "pct": 15, "desc": "solo pizzas" },
  "nota": "Tocar el timbre"
}
```

- `tipo`: `delivery` o `retiro`.
- `items[].name` debe ser **igual al nombre del producto en el POS** (no importan mayúsculas ni tildes).
  `pid` es el id del producto en el POS: es opcional, y si no coincide con el nombre, manda el nombre.
  Lo que no está en el menú del POS no se agrega: se avisa al aceptar y queda anotado en el comentario.
- `ext`: nombres de los adicionales. Se cobran con el precio del POS si existen para esa categoría;
  si no, quedan escritos en la nota del producto.
- `zona`: si hay una zona del POS con ese nombre, se usa su costo de envío; si no, se usa `envio`
  (lo que calculó el cotizador) y se avisa.
- `total`: solo referencia. Si no coincide con el total del POS, se avisa (puede ser por un cupón o un precio distinto).
- `programado`: hora pedida en milisegundos, o `null` = lo antes posible. Va en el comentario.
- `cupon`: el POS no aplica el descuento solo: lo muestra y queda en el comentario, para aplicarlo con **％ Descuento**.

La función agrega `ts`, `status: "nuevo"` y `fuente: "web"`. El POS agrega `by`, `ats` y `ok`
(la clave del pedido que creó) al aceptarlo o rechazarlo.

## Conectar la página (cuando se decida)

1. **Cuenta de servicio de Firebase**: consola de Firebase → ⚙ Configuración del proyecto →
   Cuentas de servicio → _Generar nueva clave privada_. Es un archivo JSON **secreto**: no se sube a GitHub.
2. **Vercel** (proyecto sitio-web-gratinata → Settings → Environment Variables):
   - `FIREBASE_SERVICE_ACCOUNT` = el contenido completo de ese JSON
   - `FIREBASE_DB_URL` = `https://gratinata-pos-default-rtdb.firebaseio.com`
   - `PEDIDOS_PATH` = `practica/pedidos_web` mientras se ensaya (después se borra esta variable)
3. **Repo PAGINAWEB**:
   - copiar `docs/pagina-web/api/pedido.js` a `api/pedido.js` y agregar `firebase-admin` a las dependencias;
   - al confirmar el pedido, hacer `fetch('/api/pedido', { method: 'POST', body: JSON.stringify(pedido) })`
     con el formato de arriba;
   - si responde `ok: true`: mostrar "¡Pedido recibido!" (decisión: **ya no se manda el WhatsApp**);
   - si falla o no hay respuesta: **abrir el WhatsApp como hoy**, para no perder el pedido.
4. **Reglas de Firebase**: publicar `docs/database.rules.json`. Ahí `pedidos_web` solo se puede leer y
   cambiar de estado con sesión del POS; crear pedidos solo lo puede hacer la función (la cuenta de servicio
   no pasa por las reglas).
5. Ensayar con el modo práctica y, cuando funcione, borrar `PEDIDOS_PATH` en Vercel.
