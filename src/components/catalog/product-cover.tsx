// Portadas públicas: van en un bucket de R2 PÚBLICO y separado del bucket
// privado de archivos originales. Nunca usar el bucket privado aquí.
const COVERS_BASE_URL = process.env.NEXT_PUBLIC_COVERS_BASE_URL;

export function ProductCover({
  r2Key,
  name,
  className = "",
}: {
  r2Key: string | null;
  name: string;
  className?: string;
}) {
  if (r2Key && COVERS_BASE_URL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`${COVERS_BASE_URL}/${r2Key}`}
        alt={`Portada de ${name}`}
        loading="lazy"
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`Portada de ${name}`}
      className={`flex h-full w-full items-center justify-center bg-[var(--color-salvia)] text-4xl font-semibold text-white ${className}`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}
