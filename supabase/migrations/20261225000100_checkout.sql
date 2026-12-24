-- MIDNATURE: the ordering lock, members-only cash on delivery, and guest orders joining an account.
-- Adds one private table and some functions. No existing record is changed or removed.

-- ------------------------------------------------------------------ the lock
-- One row, off. It sits in the private schema, which the web API can't reach with any key, so neither the website,
-- an admin's sign-in nor the server's secret key can switch it. Only the project owner can, in Supabase's SQL editor:
--   update private.ordering set is_open = true, changed_at = now();
-- The website also needs ORDERING_ENABLED=true in Cloudflare. Both must be on. See docs/SETUP.md.
create table private.ordering (
  only_row boolean primary key default true check (only_row),
  is_open boolean not null default false,
  changed_at timestamptz not null default now()
);
insert into private.ordering default values;
alter table private.ordering enable row level security;
revoke all on private.ordering from public, anon, authenticated, service_role;

create function private.ordering_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_open from private.ordering), false)
$$;
create function private.require_ordering() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.ordering_open() then
    raise exception 'Checkout is currently in preview mode. Order placement will be available soon.' using errcode = 'P0001', hint = 'ordering_closed';
  end if;
end $$;

-- The last line of defence: while the lock is on, no order row can be written by anyone, whatever route it takes.
create function private.guard_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_ordering();
  return new;
end $$;
create trigger a_ordering_lock before insert on public.orders for each row execute function private.guard_orders();

-- For the server to ask, never to change.
create function public.ordering_open() returns boolean
language sql stable security definer set search_path = '' as $$ select private.ordering_open() $$;

-- ------------------------------------------------- cash on delivery for members
-- A customer with a confirmed email and a Harvest Club plan that is running now. Paused and cancelled plans don't count.
create function private.cod_member(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null
    and exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null)
    and exists (select 1 from public.club_members m where m.user_id = p_user and m.status = 'active')
$$;

-- As before, except that cash on delivery is offered only to members (and to the club's own deliveries).
create or replace function private.price_cart(
  p_items jsonb, p_coupon text, p_user uuid, p_email text, p_phone text, p_state text, p_club boolean default false
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  b public.business_settings; s public.store_settings; c public.coupons;
  lines jsonb := '[]'; problems jsonb := '[]'; coupon_error text;
  it record; r record; v_interstate boolean; v_code text := upper(trim(coalesce(p_coupon, '')));
  subtotal bigint := 0; eligible bigint := 0; discount bigint := 0; shipping bigint := 0;
  running bigint := 0; given bigint := 0; d bigint; net bigint; tax bigint; total bigint := 0; tax_total bigint := 0;
  top_rate numeric := 0; ship_tax bigint := 0; ship_total bigint := 0; out_lines jsonb := '[]'; prior integer;
begin
  select * into b from public.business_settings;
  select * into s from public.store_settings;
  v_interstate := b.gst_enabled and p_state is not null and p_state <> b.state_code;

  for it in
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::integer)::integer as quantity, min(n) as n
    from jsonb_array_elements(p_items) with ordinality x(e, n) group by 1 order by 3
  loop
    select v.id, v.label, v.sku, v.price_paise, v.mrp_paise, v.available, v.is_active as v_active,
      p.id as product_id, p.name, p.slug, p.status, p.archived_at, p.hsn_code, p.club_only, p.category_id, cat.parent_id,
      case when b.gst_enabled then coalesce(p.gst_rate, b.default_gst_rate) else 0 end as rate,
      (select url from public.product_images i where i.product_id = p.id order by sort_order, id limit 1) as image_url
    into r from public.product_variants v
    join public.products p on p.id = v.product_id
    join public.categories cat on cat.id = p.category_id
    where v.id = it.variant_id;
    if not found or r.status in ('draft', 'coming_soon') or (r.club_only and not p_club) or r.archived_at is not null or not r.v_active then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'message', 'This item is no longer sold', 'available', 0);
      continue;
    end if;
    if r.status = 'out_of_stock' or r.available <= 0 then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'message', r.name || ' (' || r.label || ') is out of stock', 'available', 0);
    elsif it.quantity > least(r.available, 20) or it.quantity < 1 then
      problems := problems || jsonb_build_object('variant_id', it.variant_id, 'available', least(r.available, 20),
        'message', 'You can order up to ' || least(r.available, 20) || ' of ' || r.name || ' (' || r.label || ')');
    end if;
    lines := lines || jsonb_build_object('variant_id', r.id, 'product_id', r.product_id, 'category_id', r.category_id,
      'parent_id', r.parent_id, 'name', r.name, 'slug', r.slug, 'label', r.label, 'sku', r.sku, 'image_url', r.image_url,
      'hsn_code', r.hsn_code, 'quantity', it.quantity, 'unit', r.price_paise, 'mrp', r.mrp_paise, 'rate', r.rate,
      'gross', r.price_paise::bigint * it.quantity);
    subtotal := subtotal + r.price_paise::bigint * it.quantity;
    top_rate := greatest(top_rate, r.rate);
  end loop;

  if v_code <> '' then
    select * into c from public.coupons where code = v_code;
    if not found or not c.is_active or c.starts_at > now() then coupon_error := 'This code isn''t valid';
    elsif c.ends_at <= now() then coupon_error := 'This code has expired';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then coupon_error := 'This code has been fully used';
    elsif c.members_only and not exists (select 1 from public.club_members m where m.user_id = p_user and m.status = 'active') then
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
        where o.status not in ('expired', 'cancelled')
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

  if subtotal > 0 and (s.free_shipping_over_paise is null or subtotal - discount < s.free_shipping_over_paise) then
    shipping := s.shipping_fee_paise;
  end if;

  -- Spread the discount over the lines it applies to, to the exact paisa, then work out tax per line.
  for r in select l, n from jsonb_array_elements(lines) with ordinality x(l, n) order by n loop
    d := 0;
    if discount > 0 and (c.applies_to = 'all'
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
    'free_shipping_over', s.free_shipping_over_paise, 'cod_enabled', s.cod_enabled and (p_club or private.cod_member(p_user)));
end $$;

-- As before, except that it stops at once while ordering is locked.
create or replace function public.place_order(
  p_items jsonb, p_coupon text, p_user uuid, p_email text, p_phone text, p_address jsonb, p_method text,
  p_expected_total integer, p_gstin text, p_business text, p_club boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; b public.business_settings; o_id uuid; o_number text; l jsonb;
begin
  perform private.require_ordering();
  perform public.expire_unpaid_orders();
  -- Lock the stock rows, then the coupon, so two shoppers can't both take the last jar or the last use.
  perform 1 from public.inventory where variant_id in (
    select (e ->> 'variant_id')::uuid from jsonb_array_elements(p_items) e) order by variant_id for update;
  perform 1 from public.coupons where code = upper(trim(p_coupon)) for update;
  select * into b from public.business_settings for share;
  q := private.price_cart(p_items, p_coupon, p_user, p_email, p_phone, p_address ->> 'state_code', p_club);

  if jsonb_array_length(q -> 'lines') = 0 then raise exception 'Your cart is empty' using errcode = 'P0001'; end if;
  if jsonb_array_length(q -> 'problems') > 0 then raise exception '%', q #>> '{problems,0,message}' using errcode = 'P0001'; end if;
  if q ->> 'coupon_error' is not null then raise exception '%', q ->> 'coupon_error' using errcode = 'P0001'; end if;
  if (q ->> 'total')::integer <> p_expected_total then
    raise exception 'Prices have changed since you opened this page. Check the new total and try again.' using errcode = 'P0001';
  end if;
  if (q ->> 'total')::integer < 100 then raise exception 'The order total must be at least ₹1' using errcode = 'P0001'; end if;
  if p_method = 'cod' and not (q ->> 'cod_enabled')::boolean then
    raise exception 'Cash on delivery isn''t available' using errcode = 'P0001';
  end if;

  o_number := 'MN' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' ||
    upper(substr(translate(replace(gen_random_uuid()::text, '-', ''), '01', 'xy'), 1, 6));
  insert into public.orders (order_number, user_id, email, phone, payment_method, shipping_address, customer_gstin, customer_business,
    coupon_id, coupon_code, subtotal_paise, discount_paise, shipping_paise, shipping_tax_paise, shipping_total_paise,
    shipping_gst_rate, tax_paise, total_paise, gst_applied, prices_include_gst, is_interstate, seller_gstin, seller_state_code, expires_at)
  values (o_number, p_user, lower(p_email), p_phone, p_method, p_address,
    case when b.gst_enabled then nullif(p_gstin, '') end, case when b.gst_enabled then nullif(p_business, '') end,
    (q ->> 'coupon_id')::uuid, q ->> 'coupon_code', (q ->> 'subtotal')::integer, (q ->> 'discount')::integer,
    (q ->> 'shipping')::integer, (q ->> 'shipping_tax')::integer, (q ->> 'shipping_total')::integer,
    (q ->> 'shipping_rate')::numeric, (q ->> 'tax')::integer, (q ->> 'total')::integer,
    b.gst_enabled, b.prices_include_gst, (q ->> 'interstate')::boolean,
    case when b.gst_enabled then b.gstin end, case when b.gst_enabled then b.state_code end, now() + interval '30 minutes')
  returning id into o_id;

  for l in select * from jsonb_array_elements(q -> 'lines') loop
    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_label, sku, image_url, hsn_code,
      quantity, unit_price_paise, discount_paise, gst_rate, taxable_paise, tax_paise, total_paise)
    values (o_id, (l ->> 'product_id')::uuid, (l ->> 'variant_id')::uuid, l ->> 'name', l ->> 'label', l ->> 'sku', l ->> 'image_url',
      l ->> 'hsn_code', (l ->> 'quantity')::integer, (l ->> 'unit')::integer, (l ->> 'discount')::integer,
      (l ->> 'rate')::numeric, (l ->> 'taxable')::integer, (l ->> 'tax')::integer, (l ->> 'total')::integer);
    update public.inventory set reserved = reserved + (l ->> 'quantity')::integer where variant_id = (l ->> 'variant_id')::uuid;
  end loop;
  update public.coupons set used_count = used_count + 1 where id = (q ->> 'coupon_id')::uuid;

  if p_method = 'cod' then perform private.confirm_order(o_id, 'Cash on delivery');
  else perform private.log_event(o_id, 'pending_payment'); end if;
  return jsonb_build_object('id', o_id, 'order_number', o_number, 'total', (q ->> 'total')::integer);
end $$;

-- ------------------------------------------------------ guest orders and accounts
-- Someone who ordered as a guest and later signs up with the same email gets those orders in their account. Only an email
-- they proved is theirs by opening the link we sent counts; an account made without that proof gets nothing.
create function public.claim_guest_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare mail text; n integer;
begin
  select lower(email) into mail from auth.users
    where id = auth.uid() and email_confirmed_at is not null and confirmation_sent_at is not null and email_confirmed_at >= confirmation_sent_at;
  if mail is null then return 0; end if;
  update public.orders set user_id = auth.uid() where user_id is null and lower(email) = mail;
  get diagnostics n = row_count;
  return n;
end $$;

-- ------------------------------------------------------------------ permissions
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.ordering_open(), public.claim_guest_orders() from public, anon, authenticated;
grant execute on function public.ordering_open() to service_role;
grant execute on function public.claim_guest_orders() to authenticated;
