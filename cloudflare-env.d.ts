// Tipos de los bindings de Cloudflare. Si se regenera con `npm run cf:typegen`,
// conservar las propiedades PORTADAS y PRIVADO.
interface CloudflareEnv {
  PORTADAS: R2Bucket;
  PRIVADO: R2Bucket;
}
