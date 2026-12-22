// Tipos de la base de datos de TeachyPeasy (Supabase / PostgreSQL).
// Escritos a mano a partir de las migraciones de supabase/migrations.
// Reemplazar por la generación oficial cuando se valide el esquema:
//   npx supabase gen types typescript --project-id <ID> > src/lib/database.types.ts
// Los tipos de Insert son simplificados: solo exigen los campos obligatorios
// de forma aproximada; la validación real la hace PostgreSQL.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Tabla<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminUserRow = {
  user_id: string;
  granted_at: string;
  granted_by: string | null;
};

export type CategoryRow = {
  id: string;
  kind: "nivel" | "materia" | "tipo_recurso";
  slug: string;
  name: string;
  sort_order: number;
  created_at: string;
};

export type ProductRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  currency: "ARS";
  cover_r2_key: string | null;
  tags: string[];
  status: "draft" | "published" | "unpublished";
  published_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  search: string; // tsvector generada; solo lectura
};

export type ProductCategoryRow = { product_id: string; category_id: string };

export type DigitalFileRow = {
  id: string;
  r2_key: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  uploaded_by: string | null;
  created_at: string;
};

export type ProductFileRow = {
  id: string;
  product_id: string;
  digital_file_id: string;
  version: number;
  is_current: boolean;
  created_at: string;
};

export type CartRow = {
  id: string;
  user_id: string | null;
  session_token_hash: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
};

export type CartItemRow = {
  cart_id: string;
  product_id: string;
  quantity: number;
  added_at: string;
};

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "fulfilled"
  | "payment_failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "disputed";

export type OrderRow = {
  id: string;
  order_number: number;
  user_id: string | null;
  customer_email: string;
  customer_name: string | null;
  status: OrderStatus;
  currency: "ARS";
  subtotal_cents: number;
  discount_cents: number;
  total_cents: number;
  idempotency_key: string;
  mp_preference_id: string | null;
  mp_checkout_url: string | null;
  mp_order_id: string | null;
  mp_order_status: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price_cents_snapshot: number;
  quantity: number;
  line_total_cents: number;
};

export type OrderItemFileRow = {
  id: string;
  order_item_id: string;
  digital_file_id: string;
  product_version: number;
  original_filename_snapshot: string;
  mime_type_snapshot: string;
  size_bytes_snapshot: number;
  sha256_snapshot: string;
  created_at: string;
};

export type OrderEventRow = {
  id: number;
  order_id: string;
  event_type: string;
  actor: "system" | "webhook" | "admin" | "customer";
  actor_user_id: string | null;
  data: Json;
  occurred_at: string;
};

export type OrderNoteRow = {
  id: string;
  order_id: string;
  admin_user_id: string;
  body: string;
  created_at: string;
};

export type PaymentStatus =
  | "pending"
  | "in_process"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded"
  | "charged_back";

export type PaymentRow = {
  id: string;
  order_id: string;
  provider: "mercadopago";
  provider_payment_id: string | null;
  status: PaymentStatus;
  status_detail: string | null;
  amount_cents: number;
  currency: "ARS";
  payment_method_type: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RefundRow = {
  id: string;
  payment_id: string;
  kind: "refund" | "chargeback";
  provider_refund_id: string | null;
  amount_cents: number;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reason: string | null;
  created_at: string;
  updated_at: string;
};

export type PaymentWebhookEventRow = {
  id: string;
  provider: "mercadopago";
  dedupe_key: string;
  topic: string;
  resource_id: string;
  payload: Json;
  status: "received" | "processing" | "processed" | "ignored" | "failed";
  attempts: number;
  last_error: string | null;
  received_at: string;
  processed_at: string | null;
};

export type DeliveryMethod = "attachments" | "zip" | "link";

export type DeliveryJobRow = {
  id: string;
  order_id: string;
  reason: "initial" | "admin_resend";
  requested_by: string | null;
  method: DeliveryMethod | null;
  status: "queued" | "processing" | "sent" | "failed" | "cancelled";
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  locked_by: string | null;
  locked_until: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export type DeliveryEmailRow = {
  id: string;
  delivery_job_id: string;
  recipient: string;
  provider: "resend";
  provider_message_id: string | null;
  status: "pending" | "accepted" | "delivered" | "opened" | "bounced" | "complained" | "failed";
  attachments_count: number;
  total_bytes: number;
  files_snapshot: Json;
  created_at: string;
  updated_at: string;
};

export type DeliveryEmailEventRow = {
  id: number;
  delivery_email_id: string;
  event_type: "accepted" | "delivered" | "opened" | "bounced" | "complained" | "failed";
  provider_event_id: string | null;
  occurred_at: string;
  raw: Json;
};

export type DownloadLinkRow = {
  id: string;
  order_id: string;
  token_hash: string;
  expires_at: string;
  max_downloads: number;
  downloads_count: number;
  revoked_at: string | null;
  created_at: string;
};

export type ReviewRow = {
  id: string;
  product_id: string;
  user_id: string;
  order_id: string;
  rating: number;
  body: string | null;
  status: "pending" | "published" | "hidden";
  created_at: string;
  updated_at: string;
};

export type ClaimRow = {
  id: string;
  order_id: string;
  user_id: string | null;
  customer_email: string;
  subject: string;
  message: string;
  status: "open" | "in_review" | "resolved" | "rejected";
  resolution: string | null;
  opened_at: string;
  closed_at: string | null;
  updated_at: string;
};

export type AuditLogRow = {
  id: number;
  occurred_at: string;
  actor_user_id: string | null;
  table_name: string;
  record_id: string;
  action: "insert" | "update" | "delete";
  before_data: Json;
  after_data: Json;
};

export type ProductImageRow = {
  id: string;
  product_id: string;
  r2_key: string;
  alt_text: string;
  position: number;
  mime_type: "image/webp" | "image/png" | "image/jpeg";
  size_bytes: number;
  created_at: string;
};

export interface Database {
  public: {
    Tables: {
      profiles: Tabla<ProfileRow>;
      admin_users: Tabla<AdminUserRow>;
      categories: Tabla<CategoryRow>;
      products: Tabla<ProductRow>;
      product_categories: Tabla<ProductCategoryRow>;
      digital_files: Tabla<DigitalFileRow>;
      product_files: Tabla<ProductFileRow>;
      carts: Tabla<CartRow>;
      cart_items: Tabla<CartItemRow>;
      orders: Tabla<OrderRow>;
      order_items: Tabla<OrderItemRow>;
      order_item_files: Tabla<OrderItemFileRow>;
      order_events: Tabla<OrderEventRow>;
      order_notes: Tabla<OrderNoteRow>;
      payments: Tabla<PaymentRow>;
      refunds: Tabla<RefundRow>;
      payment_webhook_events: Tabla<PaymentWebhookEventRow>;
      delivery_jobs: Tabla<DeliveryJobRow>;
      delivery_emails: Tabla<DeliveryEmailRow>;
      delivery_email_events: Tabla<DeliveryEmailEventRow>;
      download_links: Tabla<DownloadLinkRow>;
      reviews: Tabla<ReviewRow>;
      claims: Tabla<ClaimRow>;
      product_images: Tabla<ProductImageRow>;
      audit_log: Tabla<AuditLogRow>;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      claim_delivery_jobs: {
        Args: { p_worker: string; p_limit?: number };
        Returns: DeliveryJobRow[];
      };
      consume_download_link: {
        Args: { p_token_hash: string };
        Returns: string | null;
      };
      create_guest_order: {
        Args: { p_email: string; p_name: string | null; p_items: Json; p_idempotency_key: string };
        Returns: Json;
      };
      set_current_product_file: {
        Args: { p_product_id: string; p_digital_file_id: string };
        Returns: number;
      };
      reorder_product_images: {
        Args: { p_product_id: string; p_ids: string[] };
        Returns: undefined;
      };
      registrar_orden_mercadopago: {
        Args: { p_order_id: string; p_mp_order_id: string; p_status: string };
        Returns: Json;
      };
encolar_entrega_pedido: {
        Args: { p_order_id: string };
        Returns: string;
      };
            registrar_pago_mercadopago: {
        Args: { p_order_id: string; p_payment: Json };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
