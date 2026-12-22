const formatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Convierte centavos (entero) a texto en pesos argentinos. */
export function formatPrice(cents: number): string {
  return formatter.format(cents / 100);
}
