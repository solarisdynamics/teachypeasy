# Modelo de datos (Supabase / PostgreSQL)

## Orden de migraciones
Se aplican en orden por nombre de archivo (`supabase/migrations/`):

| Archivo | Contenido |
|---|---|
| 20261203120000_base_y_helpers | Funciones de `updated_at`, inmutabilidad y actor de auditoría |
| 20261203120100_perfiles_y_roles | `profiles`, `admin_users`, `is_admin()`, alta automática de perfil |
| 20261203120200_catalogo | Categorías, productos, archivos digitales (R2) y versiones |
| 20261203120300_comercio | Carritos, pedidos, líneas, snapshots de archivos, eventos y notas |
| 20261203120400_pagos_mercadopago | Pagos, reembolsos/contracargos, webhooks idempotentes |
| 20261203120500_entregas | Cola de entregas, correos, eventos de correo, enlaces privados |
| 20261203120600_resenas_reclamos_auditoria | Reseñas verificadas, reclamos, auditoría |
| 20261203120700_permisos_minimos | Revoca privilegios amplios y concede solo lo necesario |

## Decisiones principales
- **Archivos originales inmutables:** `digital_files` no admite UPDATE. Un reemplazo crea una fila nueva y una versión nueva en `product_files`. Los archivos vinculados a compras no pueden borrarse (FK `restrict`).
- **Snapshots de compra:** `order_items` y `order_item_files` copian nombre, precio, hash y tamaño al pagar. Cambiar o borrar el producto no altera pedidos anteriores (`product_id` pasa a NULL, pero el snapshot queda).
- **Sin borrados físicos de productos:** `products.deleted_at` implementa el borrado lógico.
- **Pedidos solo se escriben desde el servidor** (service_role). Los clientes solo leen los suyos.
- **Pagos confirmados por webhook:** `payment_webhook_events.dedupe_key` es UNIQUE. El servidor hace `INSERT ... ON CONFLICT (dedupe_key) DO NOTHING` antes de procesar, y solo guarda eventos con firma válida.
- **Entregas sin duplicados:** índice parcial único impide dos envíos activos por pedido. `claim_delivery_jobs` reclama trabajos con `FOR UPDATE SKIP LOCKED`.
- **Enlaces privados:** solo se guarda el SHA-256 del token. `consume_download_link` descuenta un uso de forma atómica.
- **Sin datos de tarjeta:** ninguna tabla guarda números de tarjeta ni CVV.
- **Auditoría:** triggers `audit_row` en tablas administrativas. `audit_log` es solo lectura para administradores y no admite UPDATE ni DELETE. El actor se toma de `auth.uid()` o de `app.actor_user_id` (ver abajo).
- **Roles:** los administradores están en `admin_users`, que no es editable por los usuarios. Los clientes no tienen rol explícito.

## Actor de auditoría desde el servidor
Cuando el servidor opera con service_role, debe declarar quién actúa dentro de la misma transacción:

```sql
select set_config('app.actor_user_id', '<uuid-del-admin>', true);
```

## Cómo aplicar
1. En el proyecto de Supabase, ejecutar cada archivo de `supabase/migrations/` en orden en el SQL Editor, o usar la CLI: `supabase link --project-ref <ID>` y luego `supabase db push`.
2. Ejecutar `supabase/tests/01_verificaciones_rls.sql` y comparar con los resultados esperados que indica cada bloque.
3. Generar tipos oficiales y reemplazar `src/lib/database.types.ts`:
   `npx supabase gen types typescript --project-id <ID> > src/lib/database.types.ts`

## Pendientes (capa de aplicación, no incluidas aquí)
- Asociar compras de invitados a una cuenta verificada con el mismo correo (función segura).
- Funciones de aplicación: crear pedido con precios leídos del servidor, registrar webhooks, encolar entregas, reclamar trabajos.
- Política de descarga en R2: el Worker genera URLs firmadas a partir de `digital_files.r2_key` tras validar el enlace.
- Revisar la retención de `payment_webhook_events` y `audit_log`.
- Confirmar que el proyecto tiene el plan y los backups acordados antes de compras reales.

## Notas sobre el alcance
- Las políticas RLS se escribieron sin poder ejecutarlas aquí. Deben validarse con `supabase/tests/01_verificaciones_rls.sql` y con pruebas con usuarios reales (anónimo, comprador y administrador).
- Las escrituras de pedidos, pagos, entregas y auditoría dependen de service_role en el servidor. Nunca exponer esa clave en el navegador.
