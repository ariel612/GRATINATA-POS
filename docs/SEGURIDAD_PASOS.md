# Cerrar la base de datos (cuenta del local)

Hacer con el local cerrado. No cambiar las reglas hasta terminar el paso 3.

0. En el POS (administrador): Ventas → **Respaldo**. Guardar el archivo.
1. Firebase → Authentication → Método de acceso → habilitar **Correo electrónico/contraseña**.
2. Authentication → Usuarios → **Agregar usuario** (correo del local y contraseña larga). Copiar su **UID**.
3. En cada equipo: POS → Este equipo → **Cuenta del local** → conectar.
4. Realtime Database → Datos → agregar `autorizados` / `<UID>` = `true` (booleano).
5. Realtime Database → Reglas → **copiar las actuales a un archivo** (para volver atrás) y publicar
   `docs/database.rules.cuenta.json`.
6. Probar en cada equipo: crear un pedido, verlo en cocina, anularlo.
7. Authentication → Método de acceso → deshabilitar **Anónimo**.

Volver atrás: publicar las reglas anteriores y habilitar Anónimo.

Antes del paso 5, confirmar que ninguna otra app usa esta misma base (web, inventario, portal):
con las reglas nuevas dejaría de tener acceso. La función de pedidos web usa cuenta de servicio y no se afecta.
