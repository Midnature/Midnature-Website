-- MIDNATURE HARVEST CLUB: one yearly membership, paid once through Razorpay. Nothing here ever charges anyone by itself.
-- Only adds and replaces functions. The older plan tables (club_plans, club_members) are kept but no longer do anything.

-- ================================================================ tables
create table public.club_settings (
  id boolean primary key default true check (id),
  is_open boolean not null default true,
  price_paise integer not null default 39900 check (price_paise between 100 and 10000000), -- what the customer pays, GST inside it
  term_months integer not null default 12 check (term_months between 1 and 36),
  percent_off numeric(5, 2) not null default 10 check (percent_off between 0 and 50),
  birthday_percent numeric(5, 2) not null default 15 check (birthday_percent between 0 and 50),
  sac_code text check (sac_code ~ '^[0-9]{4,8}$'),
  gst_rate numeric(5, 2) check (gst_rate between 0 and 100), -- empty: the shop's usual rate
  updated_at timestamptz not null default now()
);
insert into public.club_settings default values;

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  member_no text not null unique,
  full_name text not null check (length(full_name) between 2 and 120),
  email text not null,
  phone text,
  birth_month smallint check (birth_month between 1 and 12),
  cancelled_at timestamptz, cancel_reason text,
  created_at timestamptz not null default now()
);
-- Each paid or complimentary year. A paid one needs its order; a complimentary one needs a reason and who gave it.
create table public.membership_terms (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships (id) on delete restrict,
  kind text not null check (kind in ('joined', 'renewal', 'complimentary')),
  order_id uuid unique references public.orders (id) on delete restrict,
  starts_on date not null, ends_on date not null check (ends_on >= starts_on),
  price_paise integer not null default 0 check (price_paise >= 0),
  is_test boolean not null default false,
  reason text, given_by uuid,
  ended_at timestamptz, ended_why text, -- refunded or cancelled before its last day
  created_at timestamptz not null default now(),
  constraint paid_or_explained check (case when kind = 'complimentary' then order_id is null and length(trim(reason)) >= 5 and given_by is not null else order_id is not null end)
);
create index membership_terms_member on public.membership_terms (membership_id, ends_on desc);

create table public.honey_selections (
  month date primary key check (extract(day from month) = 1),
  title text not null check (length(title) between 2 and 80),
  note text check (length(note) <= 600),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'), -- [{"variant_id": "...", "quantity": 1}]
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
-- What a member would like each time. It is a wish list with a date: buying it is always the member's own checkout.
create table public.honey_boxes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  every_months smallint not null default 1 check (every_months in (1, 2, 3)),
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  next_on date not null,
  last_order_id uuid references public.orders (id) on delete set null,
  reminded_for date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

alter table public.orders add column kind text not null default 'goods' check (kind in ('goods', 'membership')),
  add column club_offer text check (club_offer in ('member', 'birthday')), -- which member price this order used, if any
  add column honey_box boolean not null default false;
create index orders_membership_idx on public.orders (user_id, created_at desc) where kind = 'membership';
alter table public.products add column club_discount boolean not null default false, -- members get their percentage off
  add column members_until timestamptz; -- early access: until then only members can buy it
update public.products p set club_discount = true from public.categories c left join public.categories up on up.id = c.parent_id
  where c.id = p.category_id and (c.slug in ('honey', 'combos') or up.slug in ('honey', 'combos'));
create function private.club_discount_by_category() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.club_discount := exists (select 1 from public.categories c left join public.categories up on up.id = c.parent_id
    where c.id = new.category_id and (c.slug in ('honey', 'combos') or up.slug in ('honey', 'combos')));
  return new;
end $$;
create trigger club_discount before insert on public.products for each row execute function private.club_discount_by_category();

do $$
declare t text;
begin
  foreach t in array array['club_settings', 'memberships', 'membership_terms', 'honey_selections', 'honey_boxes'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.write_audit()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant select on public.club_settings to anon, authenticated;
grant update on public.club_settings to authenticated;
create policy "Anyone sees the club's terms" on public.club_settings for select using (true);
create policy "Admins change the club's terms" on public.club_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.memberships, public.membership_terms, public.honey_boxes to authenticated;
create policy "Own membership or admin" on public.memberships for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Own terms or admin" on public.membership_terms for select to authenticated using ((select public.is_admin()) or membership_id in (select id from public.memberships where user_id = (select auth.uid())));
create policy "Own box or admin" on public.honey_boxes for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.honey_selections to anon, authenticated;
grant insert, update, delete on public.honey_selections to authenticated;
create policy "Anyone sees published selections" on public.honey_selections for select using (is_published or (select public.is_admin()));
create policy "Admins manage selections" on public.honey_selections for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ================================================================ who is a member today
-- Years bought with test keys stop counting for good once the first real online payment has been taken.
create function private.term_counts(t public.membership_terms) returns boolean
language sql stable security definer set search_path = '' as $$
  select t.ended_at is null and (not t.is_test or not exists (select 1 from public.orders o join public.payments p on p.order_id = o.id where p.method = 'razorpay' and not o.is_test))
$$;
create function private.active_member(p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.memberships m join public.membership_terms t on t.membership_id = m.id
  where p_user is not null and m.user_id = p_user and m.cancelled_at is null and private.ist_date(now()) between t.starts_on and t.ends_on and private.term_counts(t) limit 1
$$;
create function private.birthday_ready(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.user_id = p_user and m.birth_month = extract(month from private.ist_date(now())))
    and not exists (select 1 from public.orders o where o.user_id = p_user and o.club_offer = 'birthday' and o.status not in ('expired', 'cancelled')
      and extract(year from private.ist_date(o.created_at)) = extract(year from private.ist_date(now())))
$$;
create or replace function private.cod_member(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.active_member(p_user) is not null and exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null)
$$;

-- ================================================================ prices
-- As before, and now with member prices. A member pays the lower of today's price and the club's percentage off the full
-- price (MRP), so it never adds to an offer already on a jar or pair. A code and the member price never add up either:
-- whichever saves more is used. p_club is left over from the old plans and does nothing.
create or replace function private.price_cart(
  p_items jsonb, p_coupon text, p_user uuid, p_email text, p_phone text, p_state text, p_club boolean default false
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  b public.business_settings; s public.store_settings; c public.coupons; k public.club_settings;
  lines jsonb := '[]'; problems jsonb := '[]'; coupon_error text; note text;
  it record; r record; v_interstate boolean; v_code text := upper(trim(coalesce(p_coupon, '')));
  subtotal bigint := 0; eligible bigint := 0; discount bigint := 0; shipping bigint := 0;
  running bigint := 0; given bigint := 0; d bigint; net bigint; tax bigint; total bigint := 0; tax_total bigint := 0;
  top_rate numeric := 0; ship_tax bigint := 0; ship_total bigint := 0; out_lines jsonb := '[]'; prior integer;
  member boolean := private.active_member(p_user) is not null; pct numeric; offer text; club bigint := 0; off bigint; by_club boolean := false;
begin
  select * into b from public.business_settings;
  select * into s from public.store_settings;
  select * into k from public.club_settings;
  v_interstate := b.gst_enabled and p_state is not null and p_state <> b.state_code;
  pct := k.percent_off; offer := 'member';
  if member and k.birthday_percent > pct and private.birthday_ready(p_user) then pct := k.birthday_percent; offer := 'birthday'; end if;

  for it in
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::integer)::integer as quantity, min(n) as n
    from jsonb_array_elements(p_items) with ordinality x(e, n) group by 1 order by 3
  loop
    select v.id, v.label, v.sku, v.price_paise, v.mrp_paise, v.available, v.is_active as v_active,
      p.id as product_id, p.name, p.slug, p.status, p.archived_at, p.hsn_code, p.category_id, cat.parent_id, p.club_discount,
      (p.club_only or coalesce(p.members_until > now(), false)) as members_only,
      case when b.gst_enabled then coalesce(p.gst_rate, b.default_gst_rate) else 0 end as rate,
      (select url from public.product_images i where i.product_id = p.id order by sort_order, id limit 1) as image_url
    into r from public.product_variants v
    join public.products p on p.id = v.product_id
    join public.categories cat on cat.id = p.category_id
    where v.id = it.variant_id;
    if not found or r.status in ('draft', 'coming_soon') or r.archived_at is not null or not r.v_active then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'message', 'This item is no longer sold', 'available', 0);
      continue;
    end if;
    if r.members_only and not member then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'available', 0, 'members_only', true,
        'message', r.name || ' is only for Harvest Club members. Sign in with your member account, or join the club');
    elsif r.status = 'out_of_stock' or r.available <= 0 then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'message', r.name || ' (' || r.label || ') is out of stock', 'available', 0);
    elsif it.quantity > least(r.available, 20) or it.quantity < 1 then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'available', least(r.available, 20),
        'message', 'You can order up to ' || least(r.available, 20) || ' of ' || r.name || ' (' || r.label || ')');
    end if;
    off := case when r.club_discount then greatest(r.price_paise - round(greatest(coalesce(r.mrp_paise, 0), r.price_paise) * (100 - pct) / 100.0), 0)::bigint * greatest(it.quantity, 0) else 0 end;
    club := club + off;
    lines := lines || jsonb_build_object('variant_id', r.id, 'product_id', r.product_id, 'category_id', r.category_id,
      'parent_id', r.parent_id, 'name', r.name, 'slug', r.slug, 'label', r.label, 'sku', r.sku, 'image_url', r.image_url,
      'hsn_code', r.hsn_code, 'quantity', it.quantity, 'unit', r.price_paise, 'mrp', r.mrp_paise, 'rate', r.rate,
      'gross', r.price_paise::bigint * it.quantity, 'club_off', off);
    subtotal := subtotal + r.price_paise::bigint * it.quantity;
    top_rate := greatest(top_rate, r.rate);
  end loop;

  if v_code <> '' then
    select * into c from public.coupons where code = v_code;
    if not found or not c.is_active or c.starts_at > now() then coupon_error := 'This code isn''t valid';
    elsif c.ends_at <= now() then coupon_error := 'This code has expired';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then coupon_error := 'This code has been fully used';
    elsif c.members_only and not member then
      coupon_error := 'This code is for Harvest Club members. Sign in with your member account to use it';
    elsif subtotal < c.min_order_paise then
      coupon_error := 'Spend ₹' || trim(to_char(c.min_order_paise / 100.0, 'FM999999990.##'), '.') || ' or more to use this code';
    else
      select coalesce(sum((l ->> 'gross')::bigint), 0) into eligible from jsonb_array_elements(lines) l
      where c.applies_to = 'all'
        or (c.applies_to = 'products' and (l ->> 'product_id')::uuid = any (c.product_ids))
        or (c.applies_to = 'categories' and ((l ->> 'category_id')::uuid = any (c.category_ids)
            or (l ->> 'parent_id')::uuid = any (c.category_ids)));
      if eligible = 0 then coupon_error := 'This code doesn''t apply to anything in your cart'; end if;
      if coupon_error is null and (c.first_order_only or c.per_customer_limit is not null)
         and (p_user is not null or p_email is not null or p_phone is not null) then
        select count(*) filter (where c.first_order_only or o.coupon_id = c.id) into prior from public.orders o
        where o.status not in ('expired', 'cancelled') and o.kind = 'goods'
          and (o.user_id = p_user or lower(o.email) = lower(p_email) or o.phone = p_phone);
        if c.first_order_only and prior > 0 then coupon_error := 'This code is for first orders only';
        end if;
        if coupon_error is null and c.per_customer_limit is not null then
          select count(*) into prior from public.orders o
          where o.status not in ('expired', 'cancelled') and o.coupon_id = c.id
            and (o.user_id = p_user or lower(o.email) = lower(p_email) or o.phone = p_phone);
          if prior >= c.per_customer_limit then coupon_error := 'You''ve already used this code'; end if;
        end if;
      end if;
      if coupon_error is null then
        discount := case c.kind when 'percent' then round(eligible * c.value / 100.0) else c.value end;
        discount := least(discount, coalesce(c.max_discount_paise, discount), eligible);
      end if;
    end if;
  end if;

  if member and club > 0 and club >= discount then
    if v_code <> '' and coupon_error is null then note := 'Your member price saves more than ' || v_code || ', so we used that. The two can''t be combined.'; v_code := ''; end if;
    discount := club; by_club := true;
  elsif member and club > 0 and discount > club then
    note := v_code || ' saves more than your member price, so we used that. The two can''t be combined.';
  end if;

  if subtotal > 0 and (s.free_shipping_over_paise is null or subtotal - discount < s.free_shipping_over_paise) then
    shipping := s.shipping_fee_paise;
  end if;

  -- Spread the discount over the lines it applies to, to the exact paisa, then work out tax per line.
  for r in select l, n from jsonb_array_elements(lines) with ordinality x(l, n) order by n loop
    d := 0;
    if by_club then d := (r.l ->> 'club_off')::bigint;
    elsif discount > 0 and (c.applies_to = 'all'
        or (c.applies_to = 'products' and (r.l ->> 'product_id')::uuid = any (c.product_ids))
        or (c.applies_to = 'categories' and ((r.l ->> 'category_id')::uuid = any (c.category_ids)
            or (r.l ->> 'parent_id')::uuid = any (c.category_ids)))) then
      running := running + (r.l ->> 'gross')::bigint;
      d := round(discount * running / eligible::numeric) - given;
      given := given + d;
    end if;
    net := (r.l ->> 'gross')::bigint - d;
    tax := private.tax_on(net, (r.l ->> 'rate')::numeric, b.prices_include_gst, v_interstate);
    if not b.prices_include_gst then net := net + tax; end if;
    out_lines := out_lines || (r.l || jsonb_build_object('discount', d, 'tax', tax, 'total', net, 'taxable', net - tax));
    total := total + net; tax_total := tax_total + tax;
  end loop;
  -- Delivery carries the highest rate in the order.
  ship_tax := private.tax_on(shipping, top_rate, b.prices_include_gst, v_interstate);
  ship_total := shipping + case when b.prices_include_gst then 0 else ship_tax end;

  return jsonb_build_object('lines', out_lines, 'problems', problems,
    'subtotal', subtotal, 'discount', discount, 'shipping', shipping, 'shipping_tax', ship_tax, 'shipping_total', ship_total,
    'shipping_rate', top_rate, 'tax', tax_total + ship_tax, 'total', total + ship_total,
    'gst', b.gst_enabled, 'gst_included', b.prices_include_gst, 'interstate', v_interstate,
    'coupon_code', case when v_code <> '' and coupon_error is null then v_code end,
    'coupon_id', case when v_code <> '' and coupon_error is null then c.id end, 'coupon_error', coupon_error,
    'club_member', member, 'club_offer', case when by_club then offer end, 'club_percent', pct, 'club_note', note,
    'club_could_save', case when not member and k.is_open then club else 0 end,
    'free_shipping_over', s.free_shipping_over_paise, 'cod_enabled', s.cod_enabled and private.cod_member(p_user));
end $$;

do $patch$
declare d text; a text;
begin
  -- the order remembers which member price it used
  d := pg_get_functiondef('public.place_order(jsonb,text,uuid,text,text,jsonb,text,integer,text,text,boolean)'::regprocedure);
  a := 'seller_gstin, seller_state_code, expires_at)';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'place_order is not as expected (1)'; end if;
  d := replace(d, a, 'seller_gstin, seller_state_code, expires_at, club_offer)');
  a := 'now() + interval ''30 minutes'')';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'place_order is not as expected (2)'; end if;
  d := replace(d, a, 'now() + interval ''30 minutes'', q ->> ''club_offer'')');
  -- two checkouts at once can't both use the birthday price
  a := 'perform public.expire_unpaid_orders();';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'place_order is not as expected (3)'; end if;
  d := replace(d, a, a || ' if p_user is not null then perform pg_advisory_xact_lock(hashtextextended(p_user::text, 7)); end if;');
  execute d;
  -- money that arrives after a membership checkout ran out still counts: there is no stock to miss
  d := pg_get_functiondef('public.confirm_razorpay_payment(text,text,integer,integer)'::regprocedure);
  a := 'if o.status = ''pending_payment'' then';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'confirm_razorpay_payment is not as expected'; end if;
  execute replace(d, a, 'if o.status = ''pending_payment'' or (o.kind = ''membership'' and o.status = ''expired'') then');
  -- payments made with test keys are not income
  d := pg_get_functiondef('private.summary(date,date)'::regprocedure);
  a := 'from public.payments
    where private.ist_date(received_at) between p_from and p_to';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'summary is not as expected (1)'; end if;
  d := replace(d, a, a || ' and not exists (select 1 from public.orders t where t.id = order_id and t.is_test)');
  a := 'where status = ''completed'' and private.ist_date(completed_at) between p_from and p_to';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'summary is not as expected (2)'; end if;
  d := replace(d, a, a || ' and not exists (select 1 from public.orders t where t.id = order_id and t.is_test)');
  a := 'from public.orders where private.ist_date(created_at) between p_from and p_to';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'summary is not as expected (3)'; end if;
  execute replace(d, a, a || ' and not is_test');
end $patch$;

-- ================================================================ bills
-- A test payment gets a paper that says so. It takes no number from the real series, and reports leave it out.
create or replace function private.issue_invoice(p_order uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; n record; doc uuid;
begin
  select id into doc from public.documents where order_id = p_order and kind = 'invoice';
  if found then return doc; end if;
  select * into o from public.orders where id = p_order;
  if o.is_test then select 'TEST-' || o.order_number as number, private.fiscal_year(private.ist_date(now())) as fiscal_year into n;
  else select * into n from private.next_number('invoice', now()); end if;
  insert into public.documents (kind, number, fiscal_year, order_id, gst_applied, taxable_paise, tax_paise, total_paise, data, status, cancelled_at, cancel_reason)
  values ('invoice', n.number, n.fiscal_year, o.id, o.gst_applied, o.total_paise - o.tax_paise, o.tax_paise, o.total_paise,
    private.document_header(o) || jsonb_build_object('lines', private.order_lines(o.id),
      'subtotal', o.subtotal_paise, 'discount', o.discount_paise, 'coupon_code', case when o.club_offer is not null then 'Harvest Club' else o.coupon_code end,
      'shipping', o.shipping_paise, 'shipping_tax', o.shipping_tax_paise, 'shipping_total', o.shipping_total_paise,
      'shipping_rate', o.shipping_gst_rate, 'tax', o.tax_paise, 'total', o.total_paise, 'membership', o.kind = 'membership',
      -- a GST-registered seller with only zero-rated goods issues a bill of supply
      'title', case when not o.gst_applied then 'Invoice' when o.tax_paise = 0 then 'Bill of Supply' else 'Tax Invoice' end),
    case when o.is_test then 'cancelled' else 'issued' end, case when o.is_test then now() end, case when o.is_test then 'Test payment, not a real sale' end)
  returning id into doc;
  return doc;
end $$;
create or replace function private.issue_receipt(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments; o public.orders; n record;
begin
  select * into p from public.payments where id = p_payment;
  select * into o from public.orders where id = p.order_id;
  if o.is_test then select 'TEST-R-' || o.order_number as number, private.fiscal_year(private.ist_date(now())) as fiscal_year into n;
  else select * into n from private.next_number('receipt', p.received_at); end if;
  insert into public.documents (kind, number, fiscal_year, order_id, payment_id, gst_applied, taxable_paise, tax_paise, total_paise, data, status, cancelled_at, cancel_reason)
  values ('receipt', n.number, n.fiscal_year, o.id, p.id, o.gst_applied, 0, 0, p.amount_paise,
    private.document_header(o) || jsonb_build_object('title', 'Payment Receipt', 'method', p.method,
      'reference', p.reference, 'received_at', p.received_at, 'total', p.amount_paise,
      'invoice_number', (select number from public.documents where order_id = o.id and kind = 'invoice')),
    case when o.is_test then 'cancelled' else 'issued' end, case when o.is_test then now() end, case when o.is_test then 'Test payment, not a real sale' end);
end $$;

-- ================================================================ joining and renewing
create function private.new_member_no() returns text language plpgsql volatile security definer set search_path = '' as $$
declare n text;
begin
  loop
    n := translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), '0123456789abcdef', '23456789HJKMNPRT');
    n := 'MNHC-' || substr(n, 1, 4) || '-' || substr(n, 5, 4);
    exit when not exists (select 1 from public.memberships where member_no = n);
  end loop;
  return n;
end $$;

-- The only way a paid year starts: called while a verified payment is being recorded, once for each order.
create function private.start_membership(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; m public.memberships; k public.club_settings; from_day date; last_day date;
begin
  select * into o from public.orders where id = p_order;
  select * into k from public.club_settings;
  if o.kind <> 'membership' or o.payment_status <> 'paid' then raise exception 'This order has not been paid'; end if;
  select * into m from public.memberships where user_id = o.user_id for update;
  if not found then
    insert into public.memberships (user_id, member_no, full_name, email, phone, birth_month)
    values (o.user_id, private.new_member_no(), o.shipping_address ->> 'full_name', o.email, o.phone, nullif(o.shipping_address ->> 'birth_month', '')::smallint) returning * into m;
  else
    update public.memberships set cancelled_at = null, cancel_reason = null, full_name = o.shipping_address ->> 'full_name', email = o.email, phone = o.phone,
      birth_month = coalesce(birth_month, nullif(o.shipping_address ->> 'birth_month', '')::smallint) where id = m.id;
  end if;
  -- a renewal starts the day after the current year ends, so no day is lost
  select max(t.ends_on) into last_day from public.membership_terms t where t.membership_id = m.id and t.ended_at is null and (o.is_test or not t.is_test);
  from_day := greatest(private.ist_date(now()), last_day + 1);
  insert into public.membership_terms (membership_id, kind, order_id, starts_on, ends_on, price_paise, is_test)
  values (m.id, case when exists (select 1 from public.membership_terms t where t.membership_id = m.id and t.kind <> 'complimentary' and not t.is_test) then 'renewal' else 'joined' end,
    o.id, from_day, (from_day + make_interval(months => k.term_months))::date - 1, o.total_paise, o.is_test)
  on conflict (order_id) do nothing;
end $$;

create or replace function private.confirm_order(p_order uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare it record; o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.kind = 'membership' then -- nothing to send: it is complete as soon as it is paid
    update public.orders set status = 'delivered', confirmed_at = now(), delivered_at = now(), expires_at = null where id = p_order;
    perform private.log_event(p_order, 'delivered', 'Payment received. Membership started.');
    perform private.issue_invoice(p_order);
    perform private.start_membership(p_order);
    return;
  end if;
  for it in select variant_id, sum(quantity)::integer as n from public.order_items
    where order_id = p_order and variant_id is not null group by 1 order by 1 loop
    update public.inventory set reserved = reserved - it.n where variant_id = it.variant_id;
    perform private.move_stock(it.variant_id, 'sale', -it.n, 0, 0, p_order => p_order);
  end loop;
  update public.orders set status = 'confirmed', confirmed_at = now(), expires_at = null where id = p_order;
  perform private.log_event(p_order, 'confirmed', p_note);
  perform private.issue_invoice(p_order);
end $$;

-- Starts a membership checkout. The same open checkout is handed back if someone presses twice, so nobody pays twice.
create function public.begin_membership(p_user uuid, p_email text, p_name text, p_phone text, p_state_code text, p_state text, p_birth_month integer, p_expected integer, p_test boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.club_settings; b public.business_settings; o public.orders; last_day date; rate numeric; tax bigint; apart boolean; o_number text;
begin
  perform private.require_ordering();
  if p_user is null then raise exception 'Sign in to join' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 7));
  select * into k from public.club_settings;
  select * into b from public.business_settings;
  if not k.is_open then raise exception 'The Harvest Club isn''t taking new members right now' using errcode = 'P0001'; end if;
  if k.price_paise <> p_expected then raise exception 'The price has changed since you opened this page. Reload it and check again.' using errcode = 'P0001'; end if;
  select max(t.ends_on) into last_day from public.memberships m join public.membership_terms t on t.membership_id = m.id
    where m.user_id = p_user and m.cancelled_at is null and private.term_counts(t) and (p_test or not t.is_test);
  if last_day > private.ist_date(now()) + 60 then
    raise exception 'You''re already a member until %. You can renew from 60 days before that.', to_char(last_day, 'FMDD Mon YYYY') using errcode = 'P0001';
  end if;
  select * into o from public.orders where user_id = p_user and kind = 'membership' and status = 'pending_payment' and is_test = p_test and total_paise = k.price_paise
    and razorpay_order_id is not null and expires_at > now() + interval '2 minutes' order by created_at desc limit 1;
  if found then return jsonb_build_object('id', o.id, 'order_number', o.order_number, 'total', o.total_paise, 'razorpay_order_id', o.razorpay_order_id); end if;

  rate := case when b.gst_enabled then coalesce(k.gst_rate, b.default_gst_rate) else 0 end;
  apart := b.gst_enabled and p_state_code <> b.state_code;
  tax := private.tax_on(k.price_paise, rate, true, apart);
  o_number := 'MN' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(substr(translate(replace(gen_random_uuid()::text, '-', ''), '01', 'xy'), 1, 6));
  insert into public.orders (order_number, user_id, email, phone, kind, is_test, payment_method, shipping_address, subtotal_paise, tax_paise, total_paise,
    gst_applied, prices_include_gst, is_interstate, seller_gstin, seller_state_code, expires_at)
  values (o_number, p_user, lower(p_email), p_phone, 'membership', p_test, 'razorpay',
    jsonb_build_object('full_name', p_name, 'phone', p_phone, 'line1', '', 'line2', null, 'city', '', 'pincode', '', 'state', p_state, 'state_code', p_state_code, 'birth_month', p_birth_month),
    k.price_paise, tax, k.price_paise, b.gst_enabled, true, apart, case when b.gst_enabled then b.gstin end, case when b.gst_enabled then b.state_code end, now() + interval '30 minutes')
  returning * into o;
  insert into public.order_items (order_id, product_name, variant_label, sku, hsn_code, quantity, unit_price_paise, gst_rate, taxable_paise, tax_paise, total_paise)
  values (o.id, 'MIDNATURE Harvest Club', case when k.term_months = 12 then '1 year membership' else k.term_months || ' month membership' end, 'MN-CLUB', k.sac_code, 1, k.price_paise, rate, k.price_paise - tax, tax, k.price_paise);
  perform private.log_event(o.id, 'pending_payment');
  return jsonb_build_object('id', o.id, 'order_number', o_number, 'total', k.price_paise);
end $$;

-- Follows an order: a full refund ends the year it paid for, and buying the box moves its date on.
create function private.club_follows_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare x public.honey_boxes;
begin
  if new.kind = 'membership' and new.payment_status is distinct from old.payment_status then
    if new.payment_status = 'refunded' then update public.membership_terms set ended_at = now(), ended_why = 'Refunded' where order_id = new.id and ended_at is null;
    elsif old.payment_status = 'refunded' then update public.membership_terms set ended_at = null, ended_why = null where order_id = new.id and ended_why = 'Refunded'; end if;
  elsif new.kind = 'goods' and new.status = 'confirmed' and old.status in ('pending_payment', 'expired') and new.user_id is not null then
    select * into x from public.honey_boxes where user_id = new.user_id and status = 'active' for update;
    if found and not exists (select 1 from jsonb_array_elements(x.items) e
      where (e ->> 'quantity')::integer > coalesce((select sum(i.quantity) from public.order_items i where i.order_id = new.id and i.variant_id = (e ->> 'variant_id')::uuid), 0)) then
      update public.honey_boxes set last_order_id = new.id, next_on = (private.ist_date(now()) + make_interval(months => x.every_months))::date, updated_at = now() where id = x.id;
      update public.orders set honey_box = true where id = new.id;
    end if;
  end if;
  return null;
end $$;
create trigger club_follows_order after update of status, payment_status on public.orders for each row execute function private.club_follows_order();

-- ================================================================ for the member's own page
create function public.my_membership() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('member_no', m.member_no, 'full_name', m.full_name, 'birth_month', m.birth_month, 'member_since', private.ist_date(m.created_at),
    'status', case when m.cancelled_at is not null then 'cancelled' when a.active then 'active' when c.ends_on is null then 'ended' else 'expired' end,
    'starts_on', c.starts_on, 'ends_on', c.ends_on, 'paid_until', c.paid_until, 'is_test', c.is_test, 'complimentary', c.kind = 'complimentary',
    'can_renew', not a.active or c.paid_until <= private.ist_date(now()) + 60, 'birthday_ready', a.active and private.birthday_ready(m.user_id), 'cod', private.cod_member(m.user_id),
    'cod_on', (select cod_enabled from public.store_settings))
  from public.memberships m
  cross join lateral (select private.active_member(m.user_id) is not null as active) a
  left join lateral (select t.*, (select max(z.ends_on) from public.membership_terms z where z.membership_id = m.id and private.term_counts(z)) as paid_until from public.membership_terms t where t.membership_id = m.id and private.term_counts(t)
    order by (private.ist_date(now()) between t.starts_on and t.ends_on) desc, t.ends_on desc limit 1) c on true
  where m.user_id = auth.uid()
$$;
-- Codes and offers only members can use, for members' eyes only.
create function public.member_offers() returns table (code text, kind text, value integer, min_order_paise integer, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.code, c.kind, c.value, c.min_order_paise, c.ends_at from public.coupons c
  where private.active_member(auth.uid()) is not null and c.members_only and c.is_active and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
    and (c.usage_limit is null or c.used_count < c.usage_limit) order by c.created_at desc limit 12
$$;

create function public.save_honey_box(p_items jsonb, p_every integer) returns void
language plpgsql security definer set search_path = '' as $$
declare n integer; good integer; many integer;
begin
  if private.active_member(auth.uid()) is null then raise exception 'The Monthly Honey Box is for active Harvest Club members' using errcode = 'P0001'; end if;
  if p_every not in (1, 2, 3) then raise exception 'Choose how often you''d like it' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 8 then raise exception 'Choose from 1 to 8 different jars' using errcode = 'P0001'; end if;
  select count(distinct (e ->> 'variant_id')), sum((e ->> 'quantity')::integer), count(*) filter (where (e ->> 'quantity')::integer between 1 and 6 and exists (
      select 1 from public.product_variants v join public.products p on p.id = v.product_id
      where v.id = (e ->> 'variant_id')::uuid and v.is_active and p.club_discount and p.archived_at is null and p.status not in ('draft', 'coming_soon')))
    into n, many, good from jsonb_array_elements(p_items) e;
  if n <> jsonb_array_length(p_items) or good <> n or many > 12 then raise exception 'Choose up to 12 jars from our honeys' using errcode = 'P0001'; end if;
  insert into public.honey_boxes (user_id, items, every_months, next_on) values (auth.uid(), p_items, p_every, private.ist_date(now()))
  on conflict (user_id) do update set items = excluded.items, every_months = excluded.every_months, updated_at = now(),
    next_on = case when public.honey_boxes.status = 'cancelled' then excluded.next_on else public.honey_boxes.next_on end, status = 'active';
end $$;
create function public.set_honey_box(p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.honey_boxes set updated_at = now(), status = case p_action when 'pause' then 'paused' when 'resume' then 'active' when 'cancel' then 'cancelled' end,
    next_on = case when p_action = 'resume' then greatest(next_on, private.ist_date(now())) else next_on end
  where user_id = auth.uid() and status <> 'cancelled' and p_action in ('pause', 'resume', 'cancel');
  if not found then raise exception 'There is no box to change' using errcode = 'P0001'; end if;
end $$;
-- Given once. After that only the shop can change it, so the birthday price stays a once-a-year thing.
create function public.set_birth_month(p_month integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.memberships set birth_month = p_month where user_id = auth.uid() and birth_month is null;
  if not found then raise exception 'Your birthday month is already saved. Write to us if it''s wrong.' using errcode = 'P0001'; end if;
end $$;
-- Boxes whose day has come and who haven't been told yet. Telling them is all that happens.
create function public.honey_boxes_due(p_limit integer) returns table (id uuid, email text, full_name text)
language sql volatile security definer set search_path = '' as $$
  with due as (
    select b.id from public.honey_boxes b where b.status = 'active' and b.next_on <= private.ist_date(now()) and b.reminded_for is distinct from b.next_on
      and private.active_member(b.user_id) is not null and private.ist_date(b.updated_at) < private.ist_date(now()) order by b.next_on limit p_limit for update skip locked
  ), told as (update public.honey_boxes b set reminded_for = b.next_on from due where b.id = due.id returning b.id, b.user_id)
  select told.id, m.email, m.full_name from told join public.memberships m on m.user_id = told.user_id
$$;

-- ================================================================ for admins
create function public.admin_club_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := private.ist_date(now()); fy date; r jsonb;
begin
  perform private.require_admin();
  fy := make_date(extract(year from today)::integer - case when extract(month from today) < 4 then 1 else 0 end, 4, 1);
  with m as (select x.id, x.cancelled_at, private.active_member(x.user_id) is not null as active,
      (select max(t.ends_on) from public.membership_terms t where t.membership_id = x.id and private.term_counts(t)) as last_day from public.memberships x),
  o as (select o.*, private.ist_date((select min(received_at) from public.payments p where p.order_id = o.id)) as paid_on from public.orders o where o.kind = 'membership' and not o.is_test and o.payment_status <> 'unpaid')
  select jsonb_build_object('members', (select count(*) from m), 'active', (select count(*) from m where active), 'cancelled', (select count(*) from m where cancelled_at is not null),
    'expired', (select count(*) from m where not active and cancelled_at is null), 'ending_soon', (select count(*) from m where active and last_day <= today + 30),
    'complimentary', (select count(distinct membership_id) from public.membership_terms t where t.kind = 'complimentary' and private.term_counts(t) and today between t.starts_on and t.ends_on),
    'revenue', (select coalesce(sum(total_paise - refunded_paise), 0) from o), 'revenue_month', (select coalesce(sum(total_paise - refunded_paise), 0) from o where paid_on >= date_trunc('month', today)::date),
    'revenue_year', (select coalesce(sum(total_paise - refunded_paise), 0) from o where paid_on >= fy), 'sold', (select count(*) from o),
    'renewals', (select count(*) from public.membership_terms where kind = 'renewal' and not is_test), 'boxes', (select count(*) from public.honey_boxes where status = 'active'),
    'saved', (select coalesce(sum(discount_paise), 0) from public.orders where club_offer is not null and not is_test and status not in ('expired', 'cancelled', 'pending_payment'))) into r;
  return r;
end $$;
create function public.admin_members(p_search text, p_status text, p_limit integer, p_offset integer) returns table (id uuid, member_no text, full_name text, email text, phone text, status text, starts_on date, ends_on date, kind text, is_test boolean, terms integer, box text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare s text := '%' || replace(replace(replace(trim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform private.require_admin();
  return query
  with x as (
    select m.id, m.member_no, m.full_name, m.email, m.phone,
      case when m.cancelled_at is not null then 'cancelled' when private.active_member(m.user_id) is not null then 'active' else 'expired' end as status,
      t.starts_on, t.ends_on, t.kind, coalesce(t.is_test, false) as is_test, (select count(*)::integer from public.membership_terms z where z.membership_id = m.id) as terms,
      (select b.status from public.honey_boxes b where b.user_id = m.user_id) as box, m.created_at
    from public.memberships m left join lateral (select * from public.membership_terms t where t.membership_id = m.id order by (t.ended_at is null) desc, t.ends_on desc limit 1) t on true
    where p_search is null or trim(p_search) = '' or m.full_name ilike s or m.email ilike s or m.phone like s or m.member_no ilike s)
  select x.id, x.member_no, x.full_name, x.email, x.phone, x.status, x.starts_on, x.ends_on, x.kind, x.is_test, x.terms, x.box, count(*) over ()
  from x where p_status is null or p_status = '' or x.status = p_status order by x.created_at desc limit least(p_limit, 200) offset greatest(p_offset, 0);
end $$;

-- A free membership is always recorded as one: who gave it, to whom, for how long and why. It counts as no income.
create function public.admin_give_membership(p_email text, p_months integer, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u record; m public.memberships; from_day date; last_day date;
begin
  perform private.require_admin();
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why this membership is free' using errcode = 'P0001'; end if;
  if p_months not between 1 and 24 then raise exception 'Choose from 1 to 24 months' using errcode = 'P0001'; end if;
  select a.id, a.email, p.full_name, p.phone into u from auth.users a left join public.profiles p on p.id = a.id where lower(a.email) = lower(trim(p_email));
  if not found then raise exception 'No account uses that email. Ask them to sign up first.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u.id::text, 7));
  select * into m from public.memberships where user_id = u.id for update;
  if not found then
    insert into public.memberships (user_id, member_no, full_name, email, phone) values (u.id, private.new_member_no(), case when length(trim(coalesce(u.full_name, ''))) >= 2 then left(trim(u.full_name), 120) else 'MIDNATURE member' end, lower(u.email), u.phone) returning * into m;
  else update public.memberships set cancelled_at = null, cancel_reason = null where id = m.id; end if;
  select max(ends_on) into last_day from public.membership_terms t where t.membership_id = m.id and private.term_counts(t);
  from_day := greatest(private.ist_date(now()), last_day + 1);
  insert into public.membership_terms (membership_id, kind, starts_on, ends_on, reason, given_by)
  values (m.id, 'complimentary', from_day, (from_day + make_interval(months => p_months))::date - 1, left(trim(p_reason), 300), auth.uid());
  return m.id;
end $$;
create function public.admin_cancel_membership(p_member uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is being cancelled' using errcode = 'P0001'; end if;
  update public.memberships set cancelled_at = now(), cancel_reason = left(trim(p_reason), 300) where id = p_member and cancelled_at is null;
  if not found then raise exception 'That membership is already cancelled' using errcode = 'P0001'; end if;
  update public.membership_terms set ended_at = now(), ended_why = 'Cancelled: ' || left(trim(p_reason), 250) where membership_id = p_member and ended_at is null and ends_on >= private.ist_date(now());
end $$;
create function public.admin_set_club_product(p_product uuid, p_discount boolean, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.products set club_discount = p_discount, members_until = p_until where id = p_product;
  if not found then raise exception 'Product not found' using errcode = 'P0001'; end if;
end $$;

-- ================================================================ the old plans stop here
create or replace function public.run_club_orders() returns integer language sql security definer set search_path = '' as $$ select 0 $$;
create or replace function public.join_club(p_user uuid, p_plan uuid, p_email text, p_phone text, p_address jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$ begin raise exception 'The Harvest Club is now a yearly membership' using errcode = 'P0001'; end $$;

-- ================================================================ permissions
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.begin_membership(uuid, text, text, text, text, text, integer, integer, boolean), public.my_membership(), public.member_offers(), public.save_honey_box(jsonb, integer),
  public.set_honey_box(text), public.set_birth_month(integer), public.honey_boxes_due(integer), public.admin_club_stats(), public.admin_members(text, text, integer, integer), public.admin_give_membership(text, integer, text),
  public.admin_cancel_membership(uuid, text), public.admin_set_club_product(uuid, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.begin_membership(uuid, text, text, text, text, text, integer, integer, boolean), public.honey_boxes_due(integer) to service_role;
grant execute on function public.my_membership(), public.member_offers(), public.save_honey_box(jsonb, integer), public.set_honey_box(text), public.set_birth_month(integer), public.admin_club_stats(),
  public.admin_members(text, text, integer, integer), public.admin_give_membership(text, integer, text), public.admin_cancel_membership(uuid, text), public.admin_set_club_product(uuid, boolean, timestamptz) to authenticated;
