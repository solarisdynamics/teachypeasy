import { createPublicClient } from "@/lib/supabase/public-client";
import type { CategoryRow, ProductImageRow, ProductRow } from "@/lib/database.types";

export const PAGE_SIZE = 12;

export const SORT_OPTIONS = {
  recientes: "Más recientes",
  precio_asc: "Precio: menor a mayor",
  precio_desc: "Precio: mayor a menor",
  nombre: "Nombre (A a Z)",
} as const;

export type SortKey = keyof typeof SORT_OPTIONS;

export function isSortKey(value: string | undefined): value is SortKey {
  return value !== undefined && Object.prototype.hasOwnProperty.call(SORT_OPTIONS, value);
}

const SUMMARY_COLUMNS = "id, slug, name, price_cents, cover_r2_key, tags, published_at" as const;
const DETAIL_COLUMNS =
  "id, slug, name, description, price_cents, cover_r2_key, tags, published_at" as const;

export type ProductSummary = Pick<
  ProductRow,
  "id" | "slug" | "name" | "price_cents" | "cover_r2_key" | "tags" | "published_at"
>;

export type ProductDetail = Pick<
  ProductRow,
  "id" | "slug" | "name" | "description" | "price_cents" | "cover_r2_key" | "tags" | "published_at"
>;

export type CatalogFilters = {
  categoria?: string;
  q?: string;
  orden?: SortKey;
  pagina?: number;
};

export type CatalogResult = {
  items: ProductSummary[];
  total: number;
  page: number;
  pageSize: number;
};

export async function getCategories(): Promise<CategoryRow[]> {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select("*")
    .order("kind")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`No se pudieron leer las categorías: ${error.message}`);
  return data ?? [];
}

export async function getCategoryBySlug(slug: string): Promise<CategoryRow | null> {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select("*")
    .eq("slug", slug)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer la categoría: ${error.message}`);
  return data;
}

function emptyResult(page: number): CatalogResult {
  return { items: [], total: 0, page, pageSize: PAGE_SIZE };
}

/** Lista productos publicados con filtros combinables, orden y paginación. */
export async function listProducts(filters: CatalogFilters): Promise<CatalogResult> {
  const supabase = createPublicClient();
  const page = Math.max(1, Math.floor(filters.pagina ?? 1));

  // Filtro por categoría: se resuelven los IDs de producto primero.
  // Nota: con muchos productos por categoría conviene pasar a una vista o RPC.
  let productIds: string[] | null = null;
  if (filters.categoria) {
    const category = await getCategoryBySlug(filters.categoria);
    if (!category) return emptyResult(page);

    const { data: links, error } = await supabase
      .from("product_categories")
      .select("product_id")
      .eq("category_id", category.id);
    if (error) throw new Error(`No se pudo filtrar por categoría: ${error.message}`);

    productIds = (links ?? []).map((link) => link.product_id);
    if (productIds.length === 0) return emptyResult(page);
  }

  let query = supabase
    .from("products")
    .select(SUMMARY_COLUMNS, { count: "exact" })
    .eq("status", "published")
    .is("deleted_at", null);

  if (productIds) query = query.in("id", productIds);

  const term = filters.q?.trim();
  if (term) {
    query = query.textSearch("search", term, { type: "websearch", config: "spanish" });
  }

  switch (filters.orden ?? "recientes") {
    case "precio_asc":
      query = query.order("price_cents", { ascending: true });
      break;
    case "precio_desc":
      query = query.order("price_cents", { ascending: false });
      break;
    case "nombre":
      query = query.order("name", { ascending: true });
      break;
    default:
      query = query.order("published_at", { ascending: false, nullsFirst: false });
  }

  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`No se pudieron listar los productos: ${error.message}`);

  return {
    items: data ?? [],
    total: count ?? 0,
    page,
    pageSize: PAGE_SIZE,
  };
}

export async function getFeaturedProducts(limit = 4): Promise<ProductSummary[]> {
  const { data, error } = await createPublicClient()
    .from("products")
    .select(SUMMARY_COLUMNS)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`No se pudieron leer los destacados: ${error.message}`);
  return data ?? [];
}

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  const { data, error } = await createPublicClient()
    .from("products")
    .select(DETAIL_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el producto: ${error.message}`);
  return data;
}

export async function getProductCategories(productId: string): Promise<CategoryRow[]> {
  const supabase = createPublicClient();
  const { data: links, error: linksError } = await supabase
    .from("product_categories")
    .select("category_id")
    .eq("product_id", productId);
  if (linksError) throw new Error(`No se pudieron leer las categorías: ${linksError.message}`);

  const ids = (links ?? []).map((link) => link.category_id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .in("id", ids)
    .order("kind")
    .order("sort_order");
  if (error) throw new Error(`No se pudieron leer las categorías: ${error.message}`);
  return data ?? [];
}

export async function getRelatedProducts(
  productId: string,
  categoryIds: string[],
  limit = 4,
): Promise<ProductSummary[]> {
  if (categoryIds.length === 0) return [];
  const supabase = createPublicClient();

  const { data: links, error: linksError } = await supabase
    .from("product_categories")
    .select("product_id")
    .in("category_id", categoryIds)
    .neq("product_id", productId)
    .limit(50);
  if (linksError) throw new Error(`No se pudieron leer relacionados: ${linksError.message}`);

  const ids = [...new Set((links ?? []).map((link) => link.product_id))];
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("products")
    .select(SUMMARY_COLUMNS)
    .in("id", ids)
    .eq("status", "published")
    .is("deleted_at", null)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`No se pudieron leer relacionados: ${error.message}`);
  return data ?? [];
}

/** Productos publicados por ID, para mostrar el carrito con precios actuales. */
export async function getProductsByIds(ids: string[]): Promise<ProductSummary[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createPublicClient()
    .from("products")
    .select(SUMMARY_COLUMNS)
    .in("id", ids)
    .eq("status", "published")
    .is("deleted_at", null);
  if (error) throw new Error(`No se pudo leer el carrito: ${error.message}`);
  return data ?? [];
}

export type ProductImage = Pick<ProductImageRow, "id" | "r2_key" | "alt_text" | "position">;

/** Muestras de la galería ordenadas. Solo imágenes con marca de agua, nunca archivos de entrega. */
export async function getProductImages(productId: string): Promise<ProductImage[]> {
  const { data, error } = await createPublicClient()
    .from("product_images")
    .select("id, r2_key, alt_text, position")
    .eq("product_id", productId)
    .order("position", { ascending: true });
  if (error) throw new Error(`No se pudo leer la galería: ${error.message}`);
  return data ?? [];
}
