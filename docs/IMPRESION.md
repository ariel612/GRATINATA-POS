# Impresión

## Estación de impresión

El PC del local (con la impresora XPrinter XP-A160H por USB) se marca como **estación de impresión** en
**Usuarios → Este equipo**. Desde ahí imprime solo lo que llega desde cualquier equipo:

- comandas de cocina,
- avisos de anulación ("ANULAR"),
- precuentas, tickets y pagos parciales pedidos desde un equipo que no imprime (por ejemplo, un celular).

Cada impresión se marca en `tickets/<id>/printed` con una transacción, así sale **una sola vez** aunque haya varios
equipos abiertos. La estación solo imprime lo creado desde que se activó.

En cada equipo se elige "Imprimir en este equipo": automático (sí en computador, no en celular), sí o no.
Si no hay estación configurada, cada equipo imprime lo suyo como antes.

## Sin diálogo de impresión

Chrome muestra el diálogo de impresión salvo que se abra con `--kiosk-printing`. El archivo
`Gratinata POS impresion automatica.bat` abre el POS así, en un perfil de Chrome aparte (la primera vez pide el PIN):

1. Copiar el `.bat` al Escritorio del PC del local.
2. En Windows, dejar la XPrinter como impresora **predeterminada**.
3. Abrir el POS con ese acceso directo y dejarlo abierto.
