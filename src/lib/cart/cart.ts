// Lógica pura del carrito. Sin acceso al DOM: fácil de probar.
// El precio NUNCA se guarda aquí; se consulta en el servidor.

export const MAX_QUANTITY = 1;
export const MAX_LINES = 50;

export type CartLine = { productId: string; quantity: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clampQuantity(value: number): number {
  return 1;
}

export function addLine(lines: CartLine[], productId: string, quantity = 1): CartLine[] {
  const exists = lines.some((line) => line.productId === productId);
  if (exists) return lines;
  if (lines.length >= MAX_LINES) return lines;
  return [...lines, { productId, quantity: clampQuantity(quantity) }];
}

export function setLineQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  if (quantity < 1) return removeLine(lines, productId);
  return lines.map((line) =>
    line.productId === productId ? { ...line, quantity: clampQuantity(quantity) } : line,
  );
}

export function removeLine(lines: CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

export function cartCount(lines: CartLine[]): number {
  return lines.length;
}

/** Valida lo leído de localStorage: nunca confiar en datos guardados sin revisar. */
export function parseCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    const lines: CartLine[] = [];
    for (const item of data) {
      if (typeof item !== "object" || item === null) continue;
      const { productId, quantity } = item as Record<string, unknown>;
      if (
        typeof productId === "string" &&
        UUID.test(productId) &&
        typeof quantity === "number" &&
        Number.isInteger(quantity) &&
        !seen.has(productId)
      ) {
        seen.add(productId);
        lines.push({ productId, quantity: clampQuantity(quantity) });
      }
      if (lines.length >= MAX_LINES) break;
    }
    return lines;
  } catch {
    return [];
  }
}
