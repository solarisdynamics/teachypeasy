# Etapa 5: Mercado Pago Checkout Pro mediante Orders API

> Estado: integración en revisión. No desplegar ni habilitar cobros reales hasta completar una compra de prueba y verificar el webhook de extremo a extremo.

## Flujo previsto

1. El servidor crea una order mediante `POST https://api.mercadopago.com/v1/orders` con `type: "online"`, `processing_mode: "manual"`, `total_amount`, `external_reference`, `payer.email` e `items`.
2. Mercado Pago devuelve `id` y `checkout_url`. El servidor guarda el ID y la URL y redirige al comprador a `checkout_url`.
3. Mercado Pago notifica cambios del tópico **Orders** mediante Webhooks.
4. El servidor valida `x-signature`, consulta la order en `GET /v1/orders/{id}` y contrasta los datos con el pedido local antes de registrar el resultado. Los pagos se leen desde `transactions.payments[]` de esa respuesta; sus IDs `PAY...` no se consultan en `/v1/payments/{id}`.

## Referencias oficiales consultadas

- [Crear y configurar una order de pago](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/create-order)
- [Configurar URLs de retorno](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/web-integration/configure-back-urls)
- [Cómo migrar de Payments API a Orders API](https://www.mercadopago.com.ar/developers/es/docs/checkout-api-orders/resources/migrate-payments-to-orders)
- [Webhooks](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/notifications)

## Datos confirmados en la documentación

- Para Checkout Pro vía Orders, `type` debe ser `online`.
- Para Checkout Pro vía Orders, `processing_mode` debe ser `manual`.
- `total_amount` es texto decimal y debe coincidir con la suma de `items[].unit_price * items[].quantity`.
- En `items`, son obligatorios `title`, `quantity` y `unit_price` cuando se envía la lista.
- `payer.email` es obligatorio si se envía `payer`.
- La respuesta de creación incluye `id` y `checkout_url`.
- `X-Idempotency-Key` es obligatorio y debe ser un UUID único por intento. Para reintentos del mismo pedido, la aplicación debe conservar la misma clave de idempotencia de ese intento.
- Las URLs de retorno se configuran dentro de `config.online` (`success_url`, `failure_url`, `pending_url`, `auto_return`), no como `back_urls` en la raíz.
- No se envía `notification_url` en el body. Las notificaciones se configuran desde el panel de la aplicación.
- En el panel se selecciona el evento **Order**. El JSON de notificación usa `type: "order"` y `data.id` contiene el ID de la order. El código normaliza también `orders` si llega como tópico en query string.
- El ejemplo oficial de notificación incluye `data.currency_id`, `data.total_amount` y `data.transactions.payments[]`; cada pago incluye `id`, `amount`, `status`, `status_detail` y `payment_method.type`.
- En Orders, los IDs de pagos embebidos (`PAY...`) pertenecen al recurso Order. No deben pasarse a `/v1/payments/{id}`. La integración conserva `/v1/payments/{id}` solo para notificaciones `payment` de la ruta heredada.
- `processed` en el pago de Orders se normaliza como `approved`; `failed` como `rejected`. El SQL valida el importe y moneda usando los datos del pago embebido y el pedido local.
- La respuesta de consulta de Orders incluye las transacciones dentro de `transactions.payments[]`; Orders puede contener múltiples transacciones.

## Configuración en Mercado Pago (primero credenciales de prueba)

1. Crear una aplicación con Checkout Pro y API de Orders.
2. Copiar el Access Token de prueba y guardarlo exclusivamente como secreto del servidor.
3. Configurar el Webhook para el evento/tópico Orders en `https://teachypeasy.com.ar/api/webhooks/mercadopago`.
4. Guardar la clave secreta de firma como secreto del servidor.
5. Crear/usar cuentas de prueba de vendedor y comprador según el panel de Developers.

## Secretos

```bash
npx wrangler secret put MERCADOPAGO_ACCESS_TOKEN
npx wrangler secret put MERCADOPAGO_WEBHOOK_SECRET
```

No colocar tokens en el frontend, repositorio, capturas ni mensajes.

## Migraciones de esta entrega

La base de datos ya tiene aplicada por el usuario la migración `20261205120000_mercadopago_pagos.sql`.

La secuencia incremental prevista es:

1. `20261206120000_mercadopago_orders.sql`
2. `20261207120000_mercadopago_orden_estado.sql`

No volver a ejecutar `20261205120000`. Antes de aplicar las migraciones posteriores, confirmar en Supabase si `20261206120000` ya fue aplicada. Ejecutar cada migración una sola vez y luego su SQL de verificación correspondiente.

## Estado de validación de este ZIP

Las pruebas incluidas en el proyecto fueron reportadas como 41 exitosas por quien preparó v2. Eso no demuestra que el contrato HTTP ni el webhook funcionen contra una cuenta real de prueba.

**Pendiente antes de deploy:** revisar y probar el procesamiento de `transactions.payments[]` de Orders. La implementación actual contiene una ruta que obtiene el ID de cada transacción de la order y luego consulta `/v1/payments/{id}`. La documentación de migración de Mercado Pago indica que Orders debe consultarse mediante `/v1/orders/{order_id}` y que los datos de transacción están incluidos en `transactions.payments[]`. No habilitar el deploy de pagos hasta adaptar y probar este punto, los estados de Orders y la firma del evento `orders` con un webhook real de prueba.

## Comandos locales

```bash
npm test
npm run typecheck
npm run build
```

No ejecutar `npm run cf:deploy` hasta que los tres comandos pasen y se complete una compra de prueba con webhook verificado.
