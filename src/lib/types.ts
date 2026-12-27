export type Address = { full_name: string; phone: string; line1: string; line2?: string | null; city: string; state_code: string; state: string; pincode: string; instructions?: string | null };

export type QuoteLine = {
  variant_id: string; product_id: string; name: string; slug: string; label: string; image_url: string | null;
  quantity: number; unit: number; mrp: number; gross: number; discount: number; tax: number; total: number; rate: number;
};
export type Quote = {
  lines: QuoteLine[]; problems: { variant_id: string; message: string; available: number; members_only?: boolean }[];
  subtotal: number; discount: number; shipping: number; tax: number; total: number; gst: boolean; gst_included: boolean; interstate: boolean;
  coupon_code: string | null; coupon_error: string | null; free_shipping_over: number | null; cod_enabled: boolean; online_enabled: boolean;
  club_member: boolean; club_offer: "member" | "birthday" | null; club_percent: number; club_note: string | null; club_could_save: number;
};
export type Suggestion = { variant_id: string; name: string; slug: string; label: string; image_url: string | null; price: number; mrp: number; pair: boolean };

export type DocLine = { name: string; label?: string | null; sku?: string; hsn?: string | null; quantity: number; unit?: number; discount?: number; rate: number; taxable: number; tax: number; total: number; condition?: string };
export type DocData = {
  title: string; gst: boolean; gst_included: boolean; interstate: boolean; order_number: string; order_date: string; payment_method: string; footer?: string | null;
  seller: { name: string; line1?: string; line2?: string; city?: string; state?: string; state_code?: string; pincode?: string; email?: string; phone?: string; fssai?: string; gstin?: string };
  buyer: Address & { email: string; business?: string; gstin?: string };
  lines?: DocLine[]; subtotal?: number; discount?: number; coupon_code?: string | null; shipping?: number; shipping_tax?: number; shipping_total?: number; shipping_rate?: number;
  tax?: number; total: number; reason?: string; invoice_number?: string | null; invoice_date?: string; method?: string; reference?: string | null; received_at?: string; offline?: boolean; membership?: boolean; note?: string | null;
};
export type Doc = { id: string; kind: "invoice" | "credit_note" | "receipt"; number: string; order_id: string; status: "issued" | "cancelled"; cancel_reason: string | null; issued_at: string; total_paise: number; data: DocData };

export type Summary = Record<
  | "invoices" | "invoiced" | "invoiced_tax" | "discounts" | "credit_notes" | "credited" | "credited_tax" | "net_sales" | "cogs" | "units_without_cost"
  | "gross_profit" | "stock_losses" | "gateway_fees" | "expenses" | "net_profit" | "payments_received" | "refunds_paid" | "orders" | "orders_pending"
  | "orders_shipped" | "orders_completed" | "orders_cancelled", number> & { from: string; to: string };
