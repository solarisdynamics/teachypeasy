# TeachyPeasy

Tienda online de recursos educativos digitales para docentes.
Dominio: https://teachypeasy.com.ar

Estado: **Etapa 1, base del proyecto.** Solo hay una página de bienvenida.
Mercado Pago, Resend y Supabase no están integrados todavía.

## Requisitos
- Node.js 20.9 o superior (recomendado: 22 LTS).
- npm.
- Cuenta de Cloudflare (plan Free).
- Git.

## 1. Verificar versiones antes de instalar

Las versiones de `package.json` son propuestas y **deben verificarse** con conexión:

```bash
npm view next version
npm view react version
npm view @opennextjs/cloudflare version
npm view wrangler version
npm view tailwindcss version
npm view typescript version
```

Si alguna versión fijada no existe o no es compatible con las demás, corregirla en
`package.json` antes de continuar. No usar `latest` en el archivo.

## 2. Instalación

```bash
npm install
```

## 3. Verificaciones locales

```bash
npm run typecheck    # tipos de TypeScript
npm run build        # compilación de Next.js
npm run dev          # servidor de desarrollo en http://localhost:3000
```

Resultado esperado: `typecheck` y `build` terminan sin errores, y la página
muestra el título TeachyPeasy en `localhost:3000`.

## 4. Build para Cloudflare y vista previa local

```bash
npm run cf:build
npm run cf:preview
```

Resultado esperado: la vista previa muestra la misma página que en `npm run dev`.
Anotar cualquier advertencia de tamaño del Worker o de compatibilidad.

## 5. Despliegue en Cloudflare Workers

1. Iniciar sesión: `npx wrangler login`.
2. Desplegar de forma manual la primera vez: `npm run cf:deploy`.
3. Conectar el repositorio de GitHub en el panel de Cloudflare para despliegues automáticos.
4. Vincular el dominio `teachypeasy.com.ar` al Worker en el panel (Workers & Pages → Custom Domains).

## Variables y secretos

- Nunca subir `.env`, `.dev.vars` ni claves reales al repositorio.
- Para desarrollo con Wrangler, copiar `.env.example` a `.dev.vars` y completar valores locales.
- Para producción, usar `npx wrangler secret put NOMBRE` o el panel de Cloudflare.

## Lista de verificación de la etapa 1

- [ ] `npm install` sin errores.
- [ ] `npm run typecheck` sin errores.
- [ ] `npm run build` sin errores.
- [ ] `npm run dev` muestra la página de bienvenida.
- [ ] `npm run cf:build` genera `.open-next/`.
- [ ] `npm run cf:preview` muestra la página.
- [ ] Despliegue en Workers responde en la URL `*.workers.dev`.
- [ ] Dominio `teachypeasy.com.ar` responde con HTTPS.

Si alguna verificación falla, compartir el comando ejecutado y el mensaje de error completo.

## Pendiente antes de producción
- Revisar disponibilidad de Supabase (pausa por inactividad) y copias de seguridad.
- Confirmar límites vigentes de Workers Free con la carga real.
- Ver `docs/decisiones.md`.
