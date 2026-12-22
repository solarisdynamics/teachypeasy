# Decisiones técnicas

## Adaptador Next.js → Cloudflare Workers
- **Estado:** pendiente de prueba.
- Se prueba primero **vinext** (recomendado por Cloudflare para proyectos nuevos, en beta).
- Si presenta incompatibilidades esenciales, se usa **@opennextjs/cloudflare**.
- La estructura actual usa OpenNext porque es la opción que puede configurarse sin
  verificación previa de vinext. Cambiar el adaptador no debe afectar el código de
  la aplicación, solo la configuración de build y Wrangler.

## Almacenamiento de archivos digitales
- **Cloudflare R2**, bucket privado. Descargas mediante URLs firmadas y temporales.
- Sin uso de almacenamiento local en el Worker.

## Base de datos y autenticación
- **Supabase Free** durante desarrollo y pruebas.
- Riesgo conocido: pausa por inactividad y ausencia de copias de seguridad descargables en Free.
- **Antes de abrir compras reales:** revisar disponibilidad, backups y plan de producción.

## Pendientes de verificación
- Versiones fijadas en `package.json` (verificar con `npm view <paquete> version`).
- Límites vigentes de Workers Free (CPU por solicitud, tamaño del Worker).
- Compatibilidad de `compatibility_date` y flags con la versión del adaptador.
