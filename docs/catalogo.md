# Etapa 2: catálogo público y carrito

## Rutas
| Ruta | Render | Caché | Contenido |
|---|---|---|---|
| `/` | Servidor | 5 min | Hero, niveles desde la base, novedades |
| `/catalogo` | Servidor (dinámica por filtros) | Sin caché fija | Filtros, búsqueda, orden, paginación |
| `/producto/[slug]` | Servidor | 5 min | Detalle, categorías, relacionados |
| `/carrito` | Cliente | Sin caché | Carrito en localStorage y precios del servidor |

## Reglas de seguridad
- El navegador solo ve productos `published` y sin `deleted_at`, por RLS.
- El carrito guarda IDs y cantidades. El precio se consulta siempre en el servidor.
- `localStorage` se valida al leer (`parseCart`): datos inválidos se descartan.
- Los parámetros de URL se validan antes de consultar (categoría, orden, página, búsqueda).
- Las portadas van en un bucket público de R2 separado. Los archivos originales nunca se publican.

## Compatibilidad con Cloudflare Workers
- Sin `next/image`: las portadas usan `<img>` nativo para evitar la optimización de imágenes, que requiere configuración adicional en Workers.
- Sin acceso al sistema de archivos ni a Node.js específico.
- Cliente de Supabase creado por solicitud, sin persistencia de sesión.

## Instalación de dependencias
```bash
npm install @supabase/supabase-js --save-exact
```
Verificar la versión instalada y confirmar que `package.json` la fija con `--save-exact`.

## Validación en local
1. Copiar `.env.example` a `.env.local` y completar la URL y la clave anónima.
2. `npm run typecheck` y `npm run build` sin errores.
3. `npm run dev` y revisar:
   - `/` muestra los niveles y las novedades.
   - `/catalogo` filtra por categoría, búsqueda, orden y página.
   - Un producto en borrador o despublicado no aparece en ninguna ruta.
   - `/producto/<slug-inexistente>` devuelve 404.
   - El carrito conserva los productos al recargar la página.
   - Cambiar la cantidad actualiza el subtotal y el total.
4. `npm run cf:build` y `npm run cf:preview`.

## Pendientes
- Metadatos de archivos incluidos en la ficha (formato, tamaño) mediante una vista pública sin rutas de R2.
- Filtro por categoría con muchos productos: pasar de `IN (...)` a una vista o RPC.
- Los slugs de categoría deben ser únicos entre tipos; agregar restricción global en una migración.
- Carrito en servidor para usuarios autenticados y fusión con el carrito del invitado.
- Imágenes: definir si la portada usa un dominio propio de R2.
- Buscar en SEO: sitemap y datos estructurados.
