-- MIDNATURE: core tables.
-- All money is stored as whole paise (integers) so totals never drift.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------- people

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Admin rights live in their own table so nobody can promote themselves by editing a profile.
create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null check (length(full_name) between 2 and 120),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  line1 text not null check (length(line1) between 3 and 200),
  line2 text check (length(line2) <= 200),
  city text not null check (length(city) between 2 and 80),
  state_code text not null check (state_code ~ '^[0-9]{2}$'),
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

-- -------------------------------------------------------------- settings

-- Safe for anyone to read.
create table public.store_settings (
  id boolean primary key default true check (id),
  announcement_enabled boolean not null default false,
  announcement_background text not null default '#24382B' check (announcement_background ~ '^#[0-9A-Fa-f]{6}$'),
  announcement_color text not null default '#FFFFFF' check (announcement_color ~ '^#[0-9A-Fa-f]{6}$'),
  marquee text[] not null default '{}', -- short lines that scroll across the very top
  seeds_shared integer check (seeds_shared >= 0), -- shown on the campaign card once filled in
  dispatch_note text,
  returns_note text,
  support_email text,
  support_phone text,
  instagram_url text check (instagram_url is null or instagram_url ~ '^https://'),
  shipping_fee_paise integer not null default 0 check (shipping_fee_paise >= 0),
  free_shipping_over_paise integer check (free_shipping_over_paise > 0),
  cod_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.store_settings default values;

-- Messages for the bar above the navigation. Several can run; each can be scheduled.
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  label text check (length(label) <= 40),
  message text not null check (length(message) between 2 and 160),
  code text check (length(code) <= 24),
  link_url text check (link_url is null or link_url ~ '^(/[^/]|/$|https://)'),
  link_label text check (length(link_label) <= 40),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- Admin only. GST is off until an admin turns it on.
create table public.business_settings (
  id boolean primary key default true check (id),
  legal_name text not null default 'MIDNATURE',
  address_line1 text,
  address_line2 text,
  city text,
  state_code text check (state_code ~ '^[0-9]{2}$'),
  state text,
  pincode text check (pincode ~ '^[1-9][0-9]{5}$'),
  email text,
  phone text,
  fssai_number text,
  gst_enabled boolean not null default false,
  gstin text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  prices_include_gst boolean not null default true,
  default_gst_rate numeric(5, 2) check (default_gst_rate between 0 and 100),
  invoice_prefix text not null default 'MN' check (invoice_prefix ~ '^[A-Z]{1,3}$'),
  invoice_footer text,
  updated_at timestamptz not null default now(),
  -- GST can only be switched on once the details an invoice needs are there.
  constraint gst_details_complete check (
    not gst_enabled
    or (gstin is not null and state_code is not null and default_gst_rate is not null
        and address_line1 is not null and left(gstin, 2) = state_code)
  )
);
insert into public.business_settings default values;

-- --------------------------------------------------------------- catalogue

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict check (parent_id <> id), -- set = subcategory
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 2 and 140),
  brand text not null default 'MIDNATURE',
  short_description text check (length(short_description) <= 240),
  description text,
  ingredients text,
  storage_info text,
  shelf_life text,
  status text not null default 'draft' check (status in ('active', 'draft', 'out_of_stock', 'coming_soon')),
  badge text check (length(badge) <= 24), -- small label on the photo, such as Bestseller
  origin text check (length(origin) <= 60),
  club_only boolean not null default false, -- sold only through a Harvest Club plan
  video_url text,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  hsn_code text check (hsn_code ~ '^[0-9]{4,8}$'),
  gst_rate numeric(5, 2) check (gst_rate between 0 and 100), -- null = store default
  seo_title text,
  seo_description text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null,
  alt text not null default '',
  sort_order integer not null default 0
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null,
  sku text not null unique,
  mrp_paise integer not null check (mrp_paise > 0),
  selling_price_paise integer not null check (selling_price_paise > 0),
  discount_kind text not null default 'none' check (discount_kind in ('none', 'percent', 'fixed')),
  discount_value integer not null default 0 check (discount_value >= 0), -- percent: 0-99, fixed: paise
  -- What the customer pays. Worked out here and nowhere else.
  price_paise integer not null generated always as (
    case discount_kind
      when 'percent' then selling_price_paise - round(selling_price_paise::numeric * discount_value / 100)::integer
      when 'fixed' then selling_price_paise - discount_value
      else selling_price_paise
    end
  ) stored,
  weight_grams integer check (weight_grams > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  available integer not null default 0, -- kept in step with inventory by trigger
  created_at timestamptz not null default now(),
  constraint selling_price_within_mrp check (selling_price_paise <= mrp_paise),
  constraint discount_within_price check (
    (discount_kind = 'none' and discount_value = 0)
    or (discount_kind = 'percent' and discount_value between 1 and 99)
    or (discount_kind = 'fixed' and discount_value between 1 and selling_price_paise - 1)
  )
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);

-- -------------------------------------------------------------- inventory

create table public.inventory (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  stock integer not null default 0 check (stock >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  damaged integer not null default 0 check (damaged >= 0),
  unavailable integer not null default 0 check (unavailable >= 0),
  low_stock_at integer not null default 5 check (low_stock_at >= 0),
  avg_cost_paise numeric(14, 4) check (avg_cost_paise >= 0), -- null = no cost recorded yet
  updated_at timestamptz not null default now(),
  check (reserved <= stock)
);

create type public.stock_reason as enum (
  'opening', 'purchase', 'sale', 'sale_reversed', 'return_restocked', 'return_damaged',
  'damaged', 'damaged_recovered', 'held', 'released', 'written_off', 'correction'
);

-- ------------------------------------------------------------------ orders

create type public.order_status as enum (
  'pending_payment', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'returned',
  'cancelled', 'expired', 'on_hold'
);
create type public.payment_status as enum ('unpaid', 'paid', 'partially_refunded', 'refunded');

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{3,24}$'),
  description text,
  kind text not null check (kind in ('percent', 'fixed')),
  value integer not null check (value > 0), -- percent: 1-100, fixed: paise
  min_order_paise integer not null default 0 check (min_order_paise >= 0),
  max_discount_paise integer check (max_discount_paise > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer check (usage_limit > 0),
  per_customer_limit integer check (per_customer_limit > 0),
  first_order_only boolean not null default false,
  share_in_chat boolean not null default false, -- the assistant may tell customers about it
  members_only boolean not null default false, -- needs an active Harvest Club membership
  applies_to text not null default 'all' check (applies_to in ('all', 'products', 'categories')),
  product_ids uuid[] not null default '{}',
  category_ids uuid[] not null default '{}',
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (applies_to <> 'products' or cardinality(product_ids) > 0),
  check (applies_to <> 'categories' or cardinality(category_ids) > 0)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  phone text not null,
  status public.order_status not null default 'pending_payment',
  payment_method text not null check (payment_method in ('razorpay', 'cod')),
  payment_status public.payment_status not null default 'unpaid',
  shipping_address jsonb not null,
  customer_gstin text,
  customer_business text,
  coupon_id uuid references public.coupons (id) on delete set null,
  coupon_code text,
  -- amounts
  subtotal_paise integer not null check (subtotal_paise >= 0),
  discount_paise integer not null default 0 check (discount_paise >= 0),
  shipping_paise integer not null default 0 check (shipping_paise >= 0), -- as listed
  shipping_tax_paise integer not null default 0,
  shipping_total_paise integer not null default 0,
  shipping_gst_rate numeric(5, 2) not null default 0,
  tax_paise integer not null default 0,
  total_paise integer not null check (total_paise > 0),
  -- the tax settings in force when the order was placed; later changes never touch these
  gst_applied boolean not null default false,
  prices_include_gst boolean not null default true,
  is_interstate boolean not null default false,
  seller_gstin text,
  seller_state_code text,
  -- refunds so far
  refunded_paise integer not null default 0 check (refunded_paise >= 0),
  shipping_refunded_paise integer not null default 0,
  shipping_refunded_tax_paise integer not null default 0,
  -- fulfilment
  courier text,
  tracking_number text,
  tracking_url text check (tracking_url is null or tracking_url ~ '^https?://'),
  estimated_delivery_on date,
  razorpay_order_id text unique,
  expires_at timestamptz,
  confirmed_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  check (refunded_paise <= total_paise)
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_email_idx on public.orders (lower(email));
create index orders_status_idx on public.orders (status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name text not null,
  variant_label text not null,
  sku text not null,
  image_url text,
  hsn_code text,
  quantity integer not null check (quantity > 0),
  unit_price_paise integer not null,
  discount_paise integer not null default 0,
  gst_rate numeric(5, 2) not null default 0,
  taxable_paise integer not null,
  tax_paise integer not null default 0,
  total_paise integer not null,
  refunded_quantity integer not null default 0,
  refunded_paise integer not null default 0,
  refunded_tax_paise integer not null default 0,
  check (refunded_quantity <= quantity),
  check (refunded_paise <= total_paise)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_variant_idx on public.order_items (variant_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  note text,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, id);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  reason public.stock_reason not null,
  stock_change integer not null default 0,
  damaged_change integer not null default 0,
  unavailable_change integer not null default 0,
  stock_after integer not null,
  damaged_after integer not null,
  unavailable_after integer not null,
  unit_cost_paise numeric(14, 4),
  supplier text,
  note text,
  order_id uuid references public.orders (id) on delete restrict,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements (variant_id, id desc);
create index stock_movements_created_idx on public.stock_movements (created_at);
create index stock_movements_order_idx on public.stock_movements (order_id);

-- ---------------------------------------------------------- money & papers

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  method text not null check (method in ('razorpay', 'cash', 'upi', 'bank_transfer')),
  amount_paise integer not null check (amount_paise > 0),
  fee_paise integer not null default 0 check (fee_paise >= 0), -- gateway fee, when Razorpay reports it
  reference text,
  received_at timestamptz not null default now(),
  created_by uuid
);
create unique index payments_reference_idx on public.payments (reference) where method = 'razorpay';
create index payments_order_idx on public.payments (order_id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  amount_paise integer not null check (amount_paise > 0),
  method text not null check (method in ('razorpay', 'cash', 'upi', 'bank_transfer', 'none')),
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  reason text not null,
  lines jsonb not null,
  reference text,
  failure text,
  created_by uuid,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index refunds_order_idx on public.refunds (order_id);

create table private.document_counters (
  kind text not null,
  fiscal_year text not null,
  last_number integer not null default 0,
  primary key (kind, fiscal_year)
);

-- Invoices, credit notes and receipts. `data` is a frozen copy of everything printed.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice', 'credit_note', 'receipt')),
  number text not null unique,
  fiscal_year text not null,
  order_id uuid not null references public.orders (id) on delete restrict,
  payment_id uuid unique references public.payments (id) on delete restrict,
  refund_id uuid unique references public.refunds (id) on delete restrict,
  against_id uuid references public.documents (id) on delete restrict,
  gst_applied boolean not null,
  taxable_paise integer not null,
  tax_paise integer not null,
  total_paise integer not null,
  data jsonb not null,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  cancelled_at timestamptz,
  cancel_reason text,
  issued_at timestamptz not null default now()
);
create unique index documents_one_invoice_idx on public.documents (order_id) where kind = 'invoice';
create index documents_issued_idx on public.documents (kind, issued_at);
create index documents_order_idx on public.documents (order_id);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);
insert into public.expense_categories (name) values
  ('Packaging'), ('Courier and delivery'), ('Marketing'), ('Rent and utilities'),
  ('Salaries and wages'), ('Software and website'), ('Professional fees'), ('Travel'), ('Other');

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  spent_on date not null,
  description text not null,
  vendor text,
  amount_paise integer not null check (amount_paise > 0), -- full amount paid
  claimable_gst_paise integer not null default 0 check (claimable_gst_paise >= 0),
  payment_method text,
  reference text,
  voided_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (claimable_gst_paise < amount_paise)
);
create index expenses_spent_idx on public.expenses (spent_on);

create table public.monthly_reports (
  month date primary key check (extract(day from month) = 1),
  data jsonb not null,
  generated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ everything else

create table public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) <= 120),
  email text not null check (length(email) <= 200),
  phone text check (length(phone) <= 20),
  subject text check (length(subject) <= 160),
  message text not null check (length(message) <= 4000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create table public.newsletter_subscribers (
  email text primary key check (email = lower(email) and length(email) <= 200),
  created_at timestamptz not null default now()
);

-- Only customers who bought and received a product can review it, and an admin approves each one.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  display_name text not null check (length(display_name) between 2 and 60),
  rating integer not null check (rating between 1 and 5),
  body text not null check (length(body) between 10 and 1500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);
create index reviews_product_idx on public.reviews (product_id, status);

create table private.rate_limits (
  key text primary key,
  hits integer not null,
  window_start timestamptz not null
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  changes jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);
