import { SORT_OPTIONS, type SortKey } from "@/lib/catalog/queries";

// Formularios GET: funcionan sin JavaScript y dejan las URLs compartibles.
export function CatalogControls({
  categoria,
  q,
  orden,
}: {
  categoria?: string;
  q?: string;
  orden: SortKey;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <form action="/catalogo" method="get" role="search" className="flex flex-1 gap-2">
        {categoria && <input type="hidden" name="categoria" value={categoria} />}
        {orden !== "recientes" && <input type="hidden" name="orden" value={orden} />}
        <label htmlFor="buscar" className="sr-only">Buscar materiales</label>
        <input
          id="buscar"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Buscar: matemática, evaluación, planificador…"
          className="flex-1 rounded-full border border-black/10 bg-white px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--color-salvia)]"
        />
        <button type="submit" className="rounded-full bg-[var(--color-oliva)] px-4 py-2 text-sm text-white">
          Buscar
        </button>
      </form>

      <form action="/catalogo" method="get" className="flex items-center gap-2 text-sm">
        {categoria && <input type="hidden" name="categoria" value={categoria} />}
        {q && <input type="hidden" name="q" value={q} />}
        <label htmlFor="orden">Ordenar</label>
        <select
          id="orden"
          name="orden"
          defaultValue={orden}
          className="rounded-full border border-black/10 bg-white px-3 py-2"
        >
          {(Object.keys(SORT_OPTIONS) as SortKey[]).map((key) => (
            <option key={key} value={key}>{SORT_OPTIONS[key]}</option>
          ))}
        </select>
        <button type="submit" className="rounded-full bg-white px-3 py-2 ring-1 ring-black/10">
          Aplicar
        </button>
      </form>
    </div>
  );
}
