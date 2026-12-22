// Reordenado de la galería como función pura: recibe la lista de IDs en orden y devuelve la nueva.

export type Direccion = "arriba" | "abajo";

/** Mueve un ID una posición. Devuelve null si no se puede mover (límite o ID inexistente). */
export function moverId(ids: string[], id: string, direccion: Direccion): string[] | null {
  const indice = ids.indexOf(id);
  if (indice === -1) return null;
  const destino = direccion === "arriba" ? indice - 1 : indice + 1;
  if (destino < 0 || destino >= ids.length) return null;
  const copia = [...ids];
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return copia;
}

/** Índice circular para navegar la galería (anterior/siguiente). */
export function indiceVecino(actual: number, total: number, delta: number): number {
  if (total <= 0) return 0;
  return ((actual + delta) % total + total) % total;
}
