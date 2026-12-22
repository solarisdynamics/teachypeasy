# Revisión técnica de Etapa 5 — Orders API

Se corrigió el procesamiento de pagos del webhook Orders. La API documenta que `GET /v1/orders/{id}` devuelve `transactions.payments[]` con IDs de pago propios de Orders (formato `PAY...`). Esos IDs no se consultan en `/v1/payments/{id}`. El webhook ahora transforma cada pago embebido al formato interno que consume la función SQL `registrar_pago_mercadopago`.

También se añadieron pruebas para la estructura de pagos embebidos y el mapeo de estados `processed`/`failed`.

Referencias oficiales:
- https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/create-order
- https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/notifications

Esta revisión no afirma haber realizado una compra real ni una llamada autenticada a Mercado Pago. No desplegar hasta pasar las pruebas locales y completar una compra de prueba.
