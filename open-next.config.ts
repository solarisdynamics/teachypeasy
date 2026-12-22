import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Configuración mínima. Las opciones de caché (por ejemplo, incremental cache
// con R2 o KV) se agregarán en etapas posteriores, cuando existan datos reales.
export default defineCloudflareConfig({});
