# Etapa 5 revisada

Este ZIP contiene el proyecto completo con la corrección del webhook de Orders API.

## Instalar

Hacer una copia de seguridad de `~/Documentos/teachypeasy` antes de reemplazar archivos. Descomprimir el ZIP sobre la carpeta original solo después de conservar esa copia.

## Verificar

```bash
npm install
npm test
npm run typecheck
npm run build
```

No ejecutar deploy ni nuevas migraciones hasta que estas comprobaciones terminen correctamente. La migración `20261207120000_mercadopago_orden_estado.sql` requiere que `20261206120000_mercadopago_orders.sql` ya esté aplicada. La migración `20261205120000_mercadopago_pagos.sql` ya fue aplicada y no debe repetirse.
