import Link from "next/link";
import { catalogHref } from "@/lib/catalog/url";
import type { CategoryRow } from "@/lib/database.types";

const KIND_LABELS: Record<CategoryRow["kind"], string> = {
  nivel: "Nivel educativo",
  materia: "Materia",
  tipo_recurso: "Tipo de recurso",
};

const KIND_ORDER: CategoryRow["kind"][] = ["nivel", "materia", "tipo_recurso"];

export function CatalogSidebar({
  categories,
  activeSlug,
  q,
}: {
  categories: CategoryRow[];
  activeSlug?: string;
  q?: string;
}) {
  return (
    <aside aria-label="Categorías" className="space-y-6">
      <Link
        href={catalogHref({ q })}
        className={`block text-sm ${!activeSlug ? "font-semibold text-[var(--color-oliva)]" : "hover:underline"}`}
      >
        Todo el catálogo
      </Link>
      {KIND_ORDER.map((kind) => {
        const group = categories.filter((category) => category.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-70">
              {KIND_LABELS[kind]}
            </h2>
            <ul className="space-y-1 text-sm">
              {group.map((category) => (
                <li key={category.id}>
                  <Link
                    href={catalogHref({ categoria: category.slug, q })}
                    className={`block rounded-lg px-2 py-1 ${
                      activeSlug === category.slug
                        ? "bg-[var(--color-durazno)] font-medium"
                        : "hover:bg-white"
                    }`}
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </aside>
  );
}
