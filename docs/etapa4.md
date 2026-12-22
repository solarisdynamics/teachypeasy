# Etapa 4: carrito, checkout de invitado y galería

## Qué cambia
- **R2:** `wrangler.jsonc` define dos bindings: `PORTADAS` (bucket público `teachypeasy-portadas`) y `PRIVADO` (bucket `teachypeasy-privado`, sin dominio público).
- **Galería de muestras:** tabla `product_images`, imágenes con marca de agua en `muestras/` del bucket público. Nunca se entregan.
- **Archivo descargable:** PDF limpio en `archivos/` del bucket privado, con versiones y snapshot por compra.
- **Checkout de invitado:** formulario con correo confirmado, validación en el servidor y función `create_guest_order` en PostgreSQL que calcula precios y crea snapshots de productos y archivos.
- **Contacto:** `teachypeasy@gmail.com` en el pie y en `/contacto` (fuente única en `src/lib/contacto.ts`).
- **Administración mínima:** `/admin/acceso`, `/admin/productos` y `/admin/productos/[id]` para datos, galería y archivo.

## Lo que NO incluye (etapas siguientes)
- Mercado Pago (preferencias, webhooks, estados de pago).
- Entrega automática por correo, enlaces privados y cola.
- Carrito sincronizado en servidor para usuarios con cuenta.

## Instalación (Linux)
```bash
unzip teachypeasy-etapa4.zip -d teachypeasy-etapa4 && cd teachypeasy-etapa4
npm install
npm install --save-exact @supabase/supabase-js @supabase/ssr
```

## Migraciones (en el proyecto de Supabase, en orden)
1. Si ya aplicaste hasta `20261203120700`, ejecutá solo `supabase/migrations/20261204120000_galeria_pedidos_admin.sql`.
2. Verificá con `supabase/tests/02_verificaciones_etapa4.sql`:
   - Bloque 1: 0 filas.
   - Bloques 2 y 3: error de permisos (`42501`), que es el resultado esperado.
   - Bloque 4: error `PRODUCTO_NO_DISPONIBLE`, que es el resultado esperado.

## Crear el primer administrador
El panel no crea administradores. En Supabase → Authentication → Users, creá el usuario con correo y contraseña. Luego, en el SQL Editor:
```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'TU-CORREO-ADMIN';
```

## Variables y secretos
- Local: `.env.local` con `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_COVERS_BASE_URL` y, solo para pruebas locales, `SUPABASE_SERVICE_ROLE_KEY`.
- Producción: `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`. Nunca usar `NEXT_PUBLIC_` para ese valor.
- `NEXT_PUBLIC_COVERS_BASE_URL`: URL pública del bucket `teachypeasy-portadas`. Se necesita tu URL de `r2.dev` o, mejor, un dominio propio. Sin esta variable, las muestras no se ven.

## Cargar las muestras
Desde `/admin/productos/[id]` → "Agregar imágenes". Usá las de la carpeta `muestras-webp/` (ya optimizadas, 1600 px). El orden de la lista define la portada.

## Pruebas
```bash
npm test                 # 18 pruebas de lógica pura (sin red ni base de datos)
npm run typecheck
npm run build
npm run dev              # revisar /catalogo, /producto/..., /carrito, /checkout, /contacto, /admin
npm run cf:build && npm run cf:preview
```

## Lista de verificación manual
- [ ] Un producto en borrador no aparece en el catálogo.
- [ ] No se puede publicar un producto sin archivo descargable.
- [ ] La galería cambia de imagen con flechas, miniaturas y deslizando en el celular.
- [ ] La ampliación funciona con el cursor y la pantalla completa se cierra con Escape.
- [ ] Un pedido con datos inválidos muestra errores y no crea nada.
- [ ] Reenviar el formulario con la misma clave no crea un segundo pedido.
- [ ] Cambiar el precio de un producto después de comprar no altera el pedido anterior (ver `order_items`).
- [ ] Revisar en Supabase que `digital_files` y `product_images` no son legibles con la clave anónima para el archivo privado.

## Seguridad
- El precio, el archivo vigente y el total se calculan en PostgreSQL, no en el navegador.
- Los archivos originales están solo en `teachypeasy-privado` y no tienen dominio público.
- Las funciones de pedido y de versiones solo las puede ejecutar `service_role` o un administrador verificado con `is_admin()`.
- La galería usa imágenes del bucket público. Nunca se usan como archivo de entrega.

## Pendientes conocidos
- Sin límite de frecuencia en el checkout: conviene añadirlo antes del lanzamiento.
- Si la subida de un PDF falla después de registrar el archivo, puede quedar una fila huérfana en `digital_files` (no se puede borrar desde el cliente). Revisarlas periódicamente.
- El panel es funcional pero básico: los errores se muestran como mensaje en la misma página.
- Sin ESLint configurado en el proyecto: `npm run lint` requiere agregar `eslint` y `eslint-config-next`.
- Confirmar que `process.env.SUPABASE_SERVICE_ROLE_KEY` se lee en Workers con la `compatibility_date` configurada (nodejs_compat).
