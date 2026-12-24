-- MIDNATURE: business rules. Prices, stock, tax and document numbers are all decided here,
-- inside the database, so no browser or page can get them wrong.

-- ----------------------------------------------------------- small helpers

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;

-- The server's secret key, or a direct SQL session (no JWT at all).
create function private.is_service() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.role(), '') = 'service_role'
      or (auth.role() is null and session_user in ('postgres', 'supabase_admin'));
$$;

create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_admin() or private.is_service()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
end $$;

create function private.ist_date(t timestamptz) returns date
language sql immutable set search_path = '' as $$ select (t at time zone 'Asia/Kolkata')::date $$;

-- April to March, for example 2627.
create function private.fiscal_year(d date) returns text
language sql immutable set search_path = '' as $$
  select to_char(d - interval '3 months', 'YY') || to_char(d + interval '9 months', 'YY')
$$;

-- Within a state, CGST and SGST must be equal, so the tax is always an even number of paise there.
create function private.tax_on(p_amount bigint, p_rate numeric, p_included boolean, p_interstate boolean)
returns integer language sql immutable set search_path = '' as $$
  select case
    when p_rate = 0 then 0
    when p_included and p_interstate then round(p_amount * p_rate / (100 + p_rate))::integer
    when p_included then 2 * round(p_amount * p_rate / (200 + 2 * p_rate))::integer
    when p_interstate then round(p_amount * p_rate / 100)::integer
    else 2 * round(p_amount * p_rate / 200)::integer
  end
$$;

create function private.next_number(p_kind text, p_at timestamptz) returns table (number text, fiscal_year text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare fy text := private.fiscal_year(private.ist_date(p_at)); n integer; prefix text;
begin
  select invoice_prefix into prefix from public.business_settings;
  insert into private.document_counters as c (kind, fiscal_year, last_number) values (p_kind, fy, 1)
  on conflict (kind, fiscal_year) do update set last_number = c.last_number + 1
  returning last_number into n;
  -- GST invoice numbers may be at most 16 characters.
  return query select prefix || case p_kind when 'credit_note' then 'C' when 'receipt' then 'R' else '' end
    || '/' || fy || '/' || lpad(n::text, 5, '0'), fy;
end $$;

create function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h integer;
begin
  insert into private.rate_limits as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into h;
  if random() < 0.01 then delete from private.rate_limits where window_start < now() - interval '1 day'; end if;
  return h <= p_max;
end $$;

-- ---------------------------------------------------------------- triggers

create function private.on_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (id, email, full_name)
    values (new.id, coalesce(new.email, ''), nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''));
  elsif new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end $$;
create trigger midnature_user_created after insert or update of email on auth.users
  for each row execute function private.on_user_created();

create function private.on_variant_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inventory (variant_id) values (new.id);
  return new;
end $$;
create trigger variant_created after insert on public.product_variants
  for each row execute function private.on_variant_created();

create function private.on_inventory_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.product_variants set available = new.stock - new.reserved
  where id = new.variant_id and available <> new.stock - new.reserved;
  return new;
end $$;
create trigger inventory_changed after insert or update on public.inventory
  for each row execute function private.on_inventory_change();

create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.products for each row execute function private.touch();
create trigger touch before update on public.profiles for each row execute function private.touch();
create trigger touch before update on public.store_settings for each row execute function private.touch();
create trigger touch before update on public.business_settings for each row execute function private.touch();
create trigger touch before update on public.inventory for each row execute function private.touch();

create function private.limit_images() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.products where id = new.product_id for update;
  if (select count(*) from public.product_images where product_id = new.product_id) >= 5 then
    raise exception 'A product can have at most 5 images';
  end if;
  return new;
end $$;
create trigger limit_images before insert on public.product_images
  for each row execute function private.limit_images();

create function private.one_level_categories() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null and (
    exists (select 1 from public.categories where id = new.parent_id and parent_id is not null)
    or exists (select 1 from public.categories where parent_id = new.id)
  ) then raise exception 'Subcategories can only be one level deep'; end if;
  return new;
end $$;
create trigger one_level before insert or update of parent_id on public.categories
  for each row execute function private.one_level_categories();

-- Issued documents never change. The only allowed edit is marking one cancelled.
create function private.protect_documents() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'Issued documents cannot be deleted'; end if;
  if old.status = 'cancelled'
     or (to_jsonb(new) - array['status', 'cancelled_at', 'cancel_reason'])
        <> (to_jsonb(old) - array['status', 'cancelled_at', 'cancel_reason']) then
    raise exception 'Issued documents cannot be changed';
  end if;
  return new;
end $$;
create trigger protect before update or delete on public.documents
  for each row execute function private.protect_documents();

create function private.append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'This history cannot be changed'; end $$;
create trigger append_only before update or delete on public.audit_log
  for each row execute function private.append_only();
create trigger append_only before update or delete on public.stock_movements
  for each row execute function private.append_only();

create function private.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  diff jsonb;
  who uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, jsonb_build_object('from', o -> k, 'to', n -> k)) into diff
    from jsonb_object_keys(n) k
    where o -> k is distinct from n -> k and k not in ('updated_at', 'available', 'used_count');
    if diff is null then return null; end if;
  else
    diff := coalesce(n, o) - 'data';
  end if;
  insert into public.audit_log (actor_id, actor_email, action, entity, entity_id, changes)
  values (who, coalesce((select email from public.profiles where id = who), case when who is null then 'system' end),
          lower(tg_op), tg_table_name, coalesce(n, o) ->> coalesce(tg_argv[0], 'id'), diff);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['products', 'product_variants', 'product_images', 'categories', 'coupons', 'announcements',
    'store_settings', 'business_settings', 'expenses', 'expense_categories', 'refunds', 'payments', 'documents',
    'reviews'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
      for each row execute function private.write_audit()', t);
  end loop;
end $$;
create trigger audit after insert or delete on public.admin_users for each row execute function private.write_audit('user_id');
create trigger audit after update on public.orders for each row execute function private.write_audit();
create trigger audit after update of low_stock_at on public.inventory for each row execute function private.write_audit('variant_id');

-- ------------------------------------------------------------------- stock

-- The only way stock numbers ever change. Every call leaves a line in the history.
create function private.move_stock(
  p_variant uuid, p_reason public.stock_reason, p_stock integer, p_damaged integer, p_unavailable integer,
  p_cost numeric default null, p_order uuid default null, p_note text default null, p_supplier text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare i public.inventory; new_cost numeric;
begin
  select * into i from public.inventory where variant_id = p_variant for update;
  if not found then raise exception 'Unknown product size'; end if;
  if i.stock + p_stock < i.reserved then
    raise exception 'Only % in stock and % of those are held for open checkouts', i.stock, i.reserved;
  end if;
  if i.damaged + p_damaged < 0 or i.unavailable + p_unavailable < 0 then
    raise exception 'There is not that much stock to move';
  end if;
  new_cost := i.avg_cost_paise;
  if p_reason in ('purchase', 'opening') and p_cost is not null then
    -- weighted average cost of what is on the shelf
    new_cost := case when i.avg_cost_paise is null or i.stock = 0 then p_cost
      else (i.stock * i.avg_cost_paise + p_stock * p_cost) / (i.stock + p_stock) end;
  end if;
  update public.inventory set stock = stock + p_stock, damaged = damaged + p_damaged,
    unavailable = unavailable + p_unavailable, avg_cost_paise = new_cost where variant_id = p_variant;
  insert into public.stock_movements (variant_id, reason, stock_change, damaged_change, unavailable_change,
    stock_after, damaged_after, unavailable_after, unit_cost_paise, supplier, note, order_id, created_by)
  values (p_variant, p_reason, p_stock, p_damaged, p_unavailable, i.stock + p_stock, i.damaged + p_damaged,
    i.unavailable + p_unavailable, coalesce(p_cost, i.avg_cost_paise), p_supplier, p_note, p_order, auth.uid());
end $$;

create function public.admin_receive_stock(
  p_variant uuid, p_quantity integer, p_unit_cost_paise integer, p_supplier text, p_note text, p_opening boolean
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if coalesce(p_quantity, 0) <= 0 then raise exception 'Enter how many units arrived'; end if;
  if p_unit_cost_paise < 0 then raise exception 'Cost cannot be negative'; end if;
  perform private.move_stock(p_variant, case when p_opening then 'opening' else 'purchase' end::public.stock_reason,
    p_quantity, 0, 0, p_unit_cost_paise, null, nullif(p_note, ''), nullif(p_supplier, ''));
end $$;

create function public.admin_adjust_stock(p_variant uuid, p_action text, p_quantity integer, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare q integer := p_quantity;
begin
  perform private.require_admin();
  if coalesce(q, 0) = 0 or (q < 0 and p_action <> 'correction') then raise exception 'Enter a quantity'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Add a short reason'; end if;
  case p_action
    when 'damaged' then perform private.move_stock(p_variant, 'damaged', -q, q, 0, p_note => p_note);
    when 'damaged_recovered' then perform private.move_stock(p_variant, 'damaged_recovered', q, -q, 0, p_note => p_note);
    when 'held' then perform private.move_stock(p_variant, 'held', -q, 0, q, p_note => p_note);
    when 'released' then perform private.move_stock(p_variant, 'released', q, 0, -q, p_note => p_note);
    when 'written_off' then perform private.move_stock(p_variant, 'written_off', 0, -q, 0, p_note => p_note);
    when 'correction' then perform private.move_stock(p_variant, 'correction', q, 0, 0, p_note => p_note);
    else raise exception 'Unknown stock action';
  end case;
end $$;

-- ----------------------------------------------------------------- pricing

-- p_items: [{"variant_id": "...", "quantity": 2}]
create function private.price_cart(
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
    'free_shipping_over', s.free_shipping_over_paise, 'cod_enabled', s.cod_enabled);
end $$;

create function public.quote_cart(p_items jsonb, p_coupon text, p_user uuid, p_email text, p_phone text, p_state text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.price_cart(p_items, p_coupon, p_user, p_email, p_phone, p_state)
$$;

-- --------------------------------------------------------------- documents

create function private.order_lines(p_order uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('name', product_name, 'label', variant_label, 'sku', sku, 'hsn', hsn_code,
    'quantity', quantity, 'unit', unit_price_paise, 'discount', discount_paise, 'rate', gst_rate,
    'taxable', taxable_paise, 'tax', tax_paise, 'total', total_paise) order by product_name, variant_label)
  from public.order_items where order_id = p_order
$$;

create function private.document_header(o public.orders) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'seller', jsonb_strip_nulls(jsonb_build_object('name', b.legal_name, 'line1', b.address_line1, 'line2', b.address_line2,
      'city', b.city, 'state', b.state, 'state_code', b.state_code, 'pincode', b.pincode, 'email', b.email, 'phone', b.phone,
      'fssai', b.fssai_number, 'gstin', case when o.gst_applied then o.seller_gstin end)),
    'buyer', jsonb_strip_nulls(o.shipping_address || jsonb_build_object('email', o.email,
      'business', o.customer_business, 'gstin', case when o.gst_applied then o.customer_gstin end)),
    'order_number', o.order_number, 'order_date', o.created_at, 'payment_method', o.payment_method,
    'gst', o.gst_applied, 'gst_included', o.prices_include_gst, 'interstate', o.is_interstate, 'footer', b.invoice_footer)
  from public.business_settings b
$$;

create function private.issue_invoice(p_order uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; n record; doc uuid;
begin
  select id into doc from public.documents where order_id = p_order and kind = 'invoice';
  if found then return doc; end if;
  select * into o from public.orders where id = p_order;
  select * into n from private.next_number('invoice', now());
  insert into public.documents (kind, number, fiscal_year, order_id, gst_applied, taxable_paise, tax_paise, total_paise, data)
  values ('invoice', n.number, n.fiscal_year, o.id, o.gst_applied, o.total_paise - o.tax_paise, o.tax_paise, o.total_paise,
    private.document_header(o) || jsonb_build_object('lines', private.order_lines(o.id),
      'subtotal', o.subtotal_paise, 'discount', o.discount_paise, 'coupon_code', o.coupon_code,
      'shipping', o.shipping_paise, 'shipping_tax', o.shipping_tax_paise, 'shipping_total', o.shipping_total_paise,
      'shipping_rate', o.shipping_gst_rate, 'tax', o.tax_paise, 'total', o.total_paise,
      -- a GST-registered seller with only zero-rated goods issues a bill of supply
      'title', case when not o.gst_applied then 'Invoice' when o.tax_paise = 0 then 'Bill of Supply' else 'Tax Invoice' end))
  returning id into doc;
  return doc;
end $$;

create function private.issue_receipt(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.payments; o public.orders; n record;
begin
  select * into p from public.payments where id = p_payment;
  select * into o from public.orders where id = p.order_id;
  select * into n from private.next_number('receipt', p.received_at);
  insert into public.documents (kind, number, fiscal_year, order_id, payment_id, gst_applied, taxable_paise, tax_paise, total_paise, data)
  values ('receipt', n.number, n.fiscal_year, o.id, p.id, o.gst_applied, 0, 0, p.amount_paise,
    private.document_header(o) || jsonb_build_object('title', 'Payment Receipt', 'method', p.method,
      'reference', p.reference, 'received_at', p.received_at, 'total', p.amount_paise,
      'invoice_number', (select number from public.documents where order_id = o.id and kind = 'invoice')));
end $$;

create function private.issue_credit_note(p_order uuid, p_refund uuid, p_lines jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; n record; inv public.documents; t bigint; x bigint;
begin
  select * into inv from public.documents where order_id = p_order and kind = 'invoice' and status = 'issued';
  if not found then return; end if;
  select * into o from public.orders where id = p_order;
  select sum((l ->> 'total')::bigint), sum((l ->> 'tax')::bigint) into t, x from jsonb_array_elements(p_lines) l;
  select * into n from private.next_number('credit_note', now());
  insert into public.documents (kind, number, fiscal_year, order_id, refund_id, against_id, gst_applied, taxable_paise, tax_paise, total_paise, data)
  values ('credit_note', n.number, n.fiscal_year, o.id, p_refund, inv.id, o.gst_applied, t - x, x, t,
    -- seller details are copied from the invoice, not from today's settings
    private.document_header(o) || jsonb_build_object('seller', inv.data -> 'seller', 'title', 'Credit Note', 'lines', p_lines,
      'reason', p_reason, 'invoice_number', inv.number, 'invoice_date', inv.issued_at, 'tax', x, 'total', t));
end $$;

-- ------------------------------------------------------------------ orders

create function private.log_event(p_order uuid, p_status public.order_status, p_note text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.order_events (order_id, status, note) values (p_order, p_status, p_note)
$$;

create function private.release_hold(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.inventory where variant_id in (select variant_id from public.order_items where order_id = p_order)
    order by variant_id for update;
  update public.inventory i set reserved = reserved - q.n
  from (select variant_id, sum(quantity) as n from public.order_items where order_id = p_order and variant_id is not null group by 1) q
  where i.variant_id = q.variant_id;
  update public.coupons set used_count = greatest(used_count - 1, 0)
  where id = (select coupon_id from public.orders where id = p_order);
end $$;

-- Unpaid checkouts hold stock for 30 minutes, then let it go.
create function public.expire_unpaid_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare o record; n integer := 0;
begin
  for o in select id from public.orders where status = 'pending_payment' and expires_at < now() for update skip locked loop
    perform private.release_hold(o.id);
    update public.orders set status = 'expired' where id = o.id;
    perform private.log_event(o.id, 'expired', 'Payment was not completed in time');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Turns held stock into sold stock and issues the invoice.
create function private.confirm_order(p_order uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare it record;
begin
  for it in select variant_id, sum(quantity)::integer as n from public.order_items
    where order_id = p_order and variant_id is not null group by 1 order by 1 loop
    update public.inventory set reserved = reserved - it.n where variant_id = it.variant_id;
    perform private.move_stock(it.variant_id, 'sale', -it.n, 0, 0, p_order => p_order);
  end loop;
  update public.orders set status = 'confirmed', confirmed_at = now(), expires_at = null where id = p_order;
  perform private.log_event(p_order, 'confirmed', p_note);
  perform private.issue_invoice(p_order);
end $$;

create function public.place_order(
  p_items jsonb, p_coupon text, p_user uuid, p_email text, p_phone text, p_address jsonb, p_method text,
  p_expected_total integer, p_gstin text, p_business text, p_club boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; b public.business_settings; o_id uuid; o_number text; l jsonb;
begin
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

create function public.attach_razorpay_order(p_order uuid, p_razorpay_order text) returns void
language sql security definer set search_path = '' as $$
  update public.orders set razorpay_order_id = p_razorpay_order where id = p_order and razorpay_order_id is null
$$;

-- Called only by the server after Razorpay's signature and payment record have both been checked. Safe to repeat.
create function public.confirm_razorpay_payment(p_razorpay_order text, p_payment text, p_amount integer, p_fee integer) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders; pay uuid; short boolean; it record;
begin
  select * into o from public.orders where razorpay_order_id = p_razorpay_order for update;
  if not found then raise exception 'Unknown Razorpay order'; end if;
  if exists (select 1 from public.payments where method = 'razorpay' and reference = p_payment) then return o.status::text; end if;
  if p_amount <> o.total_paise then raise exception 'Payment amount does not match the order'; end if;
  if o.payment_status <> 'unpaid' then raise exception 'This order is already paid'; end if;
  insert into public.payments (order_id, method, amount_paise, fee_paise, reference)
  values (o.id, 'razorpay', p_amount, coalesce(p_fee, 0), p_payment) returning id into pay;
  update public.orders set payment_status = 'paid' where id = o.id;

  if o.status = 'pending_payment' then
    perform private.confirm_order(o.id, 'Payment received');
  elsif o.status in ('expired', 'cancelled') then
    -- Money arrived after the hold ended: take the stock again if it is still there, otherwise flag it for a person.
    perform 1 from public.inventory where variant_id in (select variant_id from public.order_items where order_id = o.id) order by variant_id for update;
    select exists (select 1 from (select variant_id, sum(quantity) n from public.order_items where order_id = o.id group by 1) q
      left join public.inventory i on i.variant_id = q.variant_id where i.variant_id is null or i.stock - i.reserved < q.n) into short;
    if short or o.status = 'cancelled' then
      update public.orders set status = 'on_hold', expires_at = null where id = o.id;
      perform private.log_event(o.id, 'on_hold', 'Payment arrived late. We are checking stock.');
    else
      update public.inventory i set reserved = reserved + q.n
      from (select variant_id, sum(quantity) n from public.order_items where order_id = o.id group by 1) q where i.variant_id = q.variant_id;
      update public.coupons set used_count = used_count + 1 where id = o.coupon_id;
      perform private.confirm_order(o.id, 'Payment received');
    end if;
  end if;
  perform private.issue_receipt(pay);
  return (select status::text from public.orders where id = o.id);
end $$;

create function public.admin_set_order_status(
  p_order uuid, p_status public.order_status, p_courier text, p_tracking text, p_tracking_url text, p_note text,
  p_estimated date default null
) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; it record;
begin
  perform private.require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if p_status = 'cancelled' then raise exception 'Use Cancel order'; end if;
  if o.status = 'on_hold' and p_status = 'confirmed' then
    for it in select variant_id, sum(quantity)::integer n from public.order_items where order_id = o.id group by 1 order by 1 loop
      if it.variant_id is null then raise exception 'One of these products no longer exists. Refund this order instead.'; end if;
      update public.inventory set reserved = reserved + it.n where variant_id = it.variant_id and stock - reserved >= it.n;
      if not found then raise exception 'There still isn''t enough stock for this order'; end if;
    end loop;
    update public.coupons set used_count = used_count + 1 where id = o.coupon_id;
    perform private.confirm_order(o.id, nullif(p_note, ''));
    return;
  end if;
  if not ((o.status, p_status) in (('confirmed', 'processing'), ('confirmed', 'packed'), ('confirmed', 'shipped'),
      ('processing', 'packed'), ('processing', 'shipped'), ('packed', 'shipped'), ('shipped', 'out_for_delivery'), ('shipped', 'delivered'),
      ('out_for_delivery', 'delivered'), ('delivered', 'returned')) or (o.status = p_status and p_status in ('shipped', 'out_for_delivery'))) then
    raise exception 'An order can''t go from % to %', replace(o.status::text, '_', ' '), replace(p_status::text, '_', ' ');
  end if;
  update public.orders set status = p_status,
    courier = coalesce(nullif(p_courier, ''), courier), tracking_number = coalesce(nullif(p_tracking, ''), tracking_number),
    tracking_url = coalesce(nullif(p_tracking_url, ''), tracking_url),
    estimated_delivery_on = coalesce(p_estimated, estimated_delivery_on),
    shipped_at = case when p_status = 'shipped' then coalesce(shipped_at, now()) else shipped_at end,
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end
  where id = o.id;
  if o.status <> p_status or nullif(p_note, '') is not null then perform private.log_event(o.id, p_status, nullif(p_note, '')); end if;
end $$;

create function public.admin_record_payment(p_order uuid, p_method text, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; pay uuid;
begin
  perform private.require_admin();
  select * into o from public.orders where id = p_order for update;
  if o.payment_method <> 'cod' then raise exception 'Online payments are recorded by Razorpay'; end if;
  if p_method not in ('cash', 'upi', 'bank_transfer') then raise exception 'Choose how the money was received'; end if;
  if o.payment_status <> 'unpaid' then raise exception 'This order is already paid'; end if;
  if o.status not in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered') then raise exception 'This order isn''t active'; end if;
  if o.refunded_paise > 0 then raise exception 'This order already has a credit note'; end if;
  insert into public.payments (order_id, method, amount_paise, reference, created_by)
  values (o.id, p_method, o.total_paise, nullif(p_reference, ''), auth.uid()) returning id into pay;
  update public.orders set payment_status = 'paid' where id = o.id;
  perform private.issue_receipt(pay);
end $$;

-- What is left to give back on an order, as credit-note lines. Full remainder uses the exact tax left.
create function private.take_refund(p_order uuid, p_lines jsonb, p_delivery boolean, p_amount integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; it public.order_items; l jsonb; q integer; amt bigint; tax bigint; left_amt bigint; left_all bigint;
  out_lines jsonb := '[]'; running bigint := 0; given bigint := 0;
begin
  select * into o from public.orders where id = p_order;
  if p_amount is not null then
    -- A money-only refund is spread across everything still unrefunded, so tax reverses at the right rates.
    left_all := o.total_paise - o.refunded_paise;
    if p_amount <= 0 or p_amount > left_all then raise exception 'Enter an amount up to what is left on this order'; end if;
    for it in select * from public.order_items where order_id = p_order order by id for update loop
      left_amt := it.total_paise - it.refunded_paise;
      running := running + left_amt;
      amt := round(p_amount * running / left_all::numeric) - given; given := given + amt;
      if amt = 0 then continue; end if;
      tax := case when amt = left_amt then it.tax_paise - it.refunded_tax_paise
        else least(private.tax_on(amt, it.gst_rate, true, o.is_interstate), it.tax_paise - it.refunded_tax_paise) end;
      update public.order_items set refunded_paise = refunded_paise + amt, refunded_tax_paise = refunded_tax_paise + tax where id = it.id;
      out_lines := out_lines || jsonb_build_object('item_id', it.id, 'variant_id', it.variant_id, 'name', it.product_name, 'label', it.variant_label,
        'hsn', it.hsn_code, 'quantity', 0, 'rate', it.gst_rate, 'taxable', amt - tax, 'tax', tax, 'total', amt);
    end loop;
    amt := p_amount - given;
  else
    for l in select * from jsonb_array_elements(coalesce(p_lines, '[]')) loop
      q := (l ->> 'quantity')::integer;
      select * into it from public.order_items where id = (l ->> 'item_id')::uuid and order_id = p_order for update;
      if not found or q < 1 or q > it.quantity - it.refunded_quantity then raise exception 'Check the quantities being returned'; end if;
      left_amt := it.total_paise - it.refunded_paise;
      amt := case when q = it.quantity - it.refunded_quantity then left_amt
        else least(round(it.total_paise * q / it.quantity::numeric), left_amt) end;
      tax := case when amt = left_amt then it.tax_paise - it.refunded_tax_paise
        else least(private.tax_on(amt, it.gst_rate, true, o.is_interstate), it.tax_paise - it.refunded_tax_paise) end;
      update public.order_items set refunded_quantity = refunded_quantity + q, refunded_paise = refunded_paise + amt,
        refunded_tax_paise = refunded_tax_paise + tax where id = it.id;
      out_lines := out_lines || jsonb_build_object('item_id', it.id, 'variant_id', it.variant_id, 'name', it.product_name, 'label', it.variant_label,
        'hsn', it.hsn_code, 'quantity', q, 'condition', coalesce(l ->> 'condition', 'none'), 'rate', it.gst_rate,
        'taxable', amt - tax, 'tax', tax, 'total', amt);
    end loop;
    amt := case when p_delivery then o.shipping_total_paise - o.shipping_refunded_paise else 0 end;
  end if;
  if amt > 0 then
    tax := case when amt = o.shipping_total_paise - o.shipping_refunded_paise then o.shipping_tax_paise - o.shipping_refunded_tax_paise
      else least(private.tax_on(amt, o.shipping_gst_rate, true, o.is_interstate), o.shipping_tax_paise - o.shipping_refunded_tax_paise) end;
    update public.orders set shipping_refunded_paise = shipping_refunded_paise + amt,
      shipping_refunded_tax_paise = shipping_refunded_tax_paise + tax where id = p_order;
    out_lines := out_lines || jsonb_build_object('name', 'Delivery', 'quantity', 0, 'delivery', true, 'rate', o.shipping_gst_rate,
      'taxable', amt - tax, 'tax', tax, 'total', amt);
  end if;
  if jsonb_array_length(out_lines) = 0 then raise exception 'Choose what to refund'; end if;
  return out_lines;
end $$;

-- Step 1 of a refund: work out and reserve the amount. Step 2 is finish_refund or fail_refund.
create function public.admin_begin_refund(
  p_order uuid, p_lines jsonb, p_delivery boolean, p_amount integer, p_method text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders; lines jsonb; total integer; rid uuid;
begin
  perform private.require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.payment_status not in ('paid', 'partially_refunded') then raise exception 'There is no payment to refund on this order'; end if;
  if o.status in ('confirmed', 'processing', 'packed') and p_amount is null and jsonb_array_length(coalesce(p_lines, '[]')) > 0 then
    raise exception 'This order hasn''t shipped. Cancel it to refund the items and put the stock back.';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Add a reason'; end if;
  if p_method = 'razorpay' and o.payment_method <> 'razorpay' then raise exception 'This order wasn''t paid through Razorpay'; end if;
  if p_method not in ('razorpay', 'cash', 'upi', 'bank_transfer') then raise exception 'Choose how to refund'; end if;
  lines := private.take_refund(p_order, p_lines, p_delivery, p_amount);
  select sum((l ->> 'total')::integer) into total from jsonb_array_elements(lines) l;
  update public.orders set refunded_paise = refunded_paise + total,
    payment_status = case when refunded_paise + total >= total_paise then 'refunded' else 'partially_refunded' end::public.payment_status
  where id = p_order;
  insert into public.refunds (order_id, amount_paise, method, reason, lines, created_by)
  values (p_order, total, p_method, p_reason, lines, auth.uid()) returning id into rid;
  return jsonb_build_object('id', rid, 'amount', total);
end $$;

create function public.finish_refund(p_refund uuid, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.refunds; l jsonb; sale_cost numeric; stock_back boolean;
begin
  perform private.require_admin();
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception 'Refund not found'; end if;
  if r.status = 'completed' then return; end if;
  if r.status = 'failed' then raise exception 'This refund has already failed'; end if;
  -- Only the server may say a Razorpay refund went through.
  if r.method = 'razorpay' and not private.is_service() then raise exception 'Razorpay refunds are completed by Razorpay'; end if;
  update public.refunds set status = 'completed', reference = nullif(p_reference, ''), completed_at = now() where id = r.id;
  -- a cancelled order already put its stock back
  select status <> 'cancelled' into stock_back from public.orders where id = r.order_id;
  for l in select * from jsonb_array_elements(r.lines) loop
    if stock_back and l ->> 'variant_id' is not null and l ->> 'condition' in ('restock', 'damaged') then
      select unit_cost_paise into sale_cost from public.stock_movements
        where order_id = r.order_id and variant_id = (l ->> 'variant_id')::uuid and reason = 'sale' order by id desc limit 1;
      if l ->> 'condition' = 'restock' then
        perform private.move_stock((l ->> 'variant_id')::uuid, 'return_restocked', (l ->> 'quantity')::integer, 0, 0, sale_cost, r.order_id, r.reason);
      else
        perform private.move_stock((l ->> 'variant_id')::uuid, 'return_damaged', 0, (l ->> 'quantity')::integer, 0, sale_cost, r.order_id, r.reason);
      end if;
    end if;
  end loop;
  perform private.issue_credit_note(r.order_id, r.id, r.lines, r.reason);
end $$;

create function public.fail_refund(p_refund uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.refunds; l jsonb;
begin
  if not private.is_service() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into r from public.refunds where id = p_refund for update;
  if r.status <> 'pending' then return; end if;
  for l in select * from jsonb_array_elements(r.lines) loop
    if (l ->> 'delivery')::boolean then
      update public.orders set shipping_refunded_paise = shipping_refunded_paise - (l ->> 'total')::integer,
        shipping_refunded_tax_paise = shipping_refunded_tax_paise - (l ->> 'tax')::integer where id = r.order_id;
    else
      update public.order_items set refunded_quantity = refunded_quantity - (l ->> 'quantity')::integer,
        refunded_paise = refunded_paise - (l ->> 'total')::integer, refunded_tax_paise = refunded_tax_paise - (l ->> 'tax')::integer
      where id = (l ->> 'item_id')::uuid;
    end if;
  end loop;
  update public.orders set refunded_paise = refunded_paise - r.amount_paise,
    payment_status = case when refunded_paise - r.amount_paise = 0 then 'paid' else 'partially_refunded' end::public.payment_status
  where id = r.order_id;
  update public.refunds set status = 'failed', failure = p_message where id = r.id;
end $$;

-- Cancel before delivery. Stock goes back; the invoice is cancelled, or credited if it belongs to an earlier month
-- or money was received.
create function public.admin_cancel_order(p_order uuid, p_reason text, p_restock boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; it record; inv public.documents; lines jsonb; was_paid boolean;
begin
  perform private.require_admin();
  if coalesce(trim(p_reason), '') = '' then raise exception 'Add a reason'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status not in ('pending_payment', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'on_hold') then
    raise exception 'This order can no longer be cancelled';
  end if;
  if o.status = 'pending_payment' then
    perform private.release_hold(o.id);
  elsif o.status <> 'on_hold' then
    -- whatever was sold and hasn't already come back
    for it in select s.variant_id, -sum(s.stock_change + s.damaged_change)::integer as n,
        max(s.unit_cost_paise) filter (where s.reason = 'sale') as cost
      from public.stock_movements s where s.order_id = o.id group by 1 order by 1 loop
      if it.n <= 0 then continue; end if;
      if p_restock then perform private.move_stock(it.variant_id, 'sale_reversed', it.n, 0, 0, it.cost, o.id, p_reason);
      else perform private.move_stock(it.variant_id, 'return_damaged', 0, it.n, 0, it.cost, o.id, p_reason); end if;
    end loop;
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = o.coupon_id;
  end if;
  update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, expires_at = null where id = o.id;
  perform private.log_event(o.id, 'cancelled', p_reason);

  select * into inv from public.documents where order_id = o.id and kind = 'invoice' and status = 'issued';
  was_paid := o.payment_status <> 'unpaid';
  if inv.id is not null and not was_paid then
    if private.fiscal_year(private.ist_date(inv.issued_at)) || to_char(private.ist_date(inv.issued_at), 'MM')
       = private.fiscal_year(private.ist_date(now())) || to_char(private.ist_date(now()), 'MM') then
      update public.documents set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason where id = inv.id;
    else
      lines := private.take_refund(o.id, null, null, o.total_paise);
      update public.orders set refunded_paise = total_paise where id = o.id;
      perform private.issue_credit_note(o.id, null, lines, p_reason);
    end if;
  end if;
  -- A paid order keeps its invoice; the refund that follows issues the credit note.
end $$;

create function public.admin_archive_or_delete_product(p_product uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from public.stock_movements m join public.product_variants v on v.id = m.variant_id where v.product_id = p_product)
     or exists (select 1 from public.order_items where product_id = p_product) then
    update public.products set archived_at = now(), status = 'draft' where id = p_product;
    return 'archived';
  end if;
  delete from public.products where id = p_product;
  return 'deleted';
end $$;

-- Saves a product with its sizes and images in one go. Runs as the signed-in user, so RLS still applies.
create function public.admin_save_product(p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare pid uuid := nullif(p ->> 'id', '')::uuid; v jsonb; vid uuid; keep uuid[] := '{}'; old record; n integer;
begin
  if not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p ->> 'status' not in ('draft', 'coming_soon') then
    if jsonb_array_length(p -> 'images') = 0 then raise exception 'Add at least one image before publishing'; end if;
    if not exists (select 1 from jsonb_array_elements(p -> 'variants') x where (x ->> 'is_active')::boolean) then
      raise exception 'Add at least one size that is on sale before publishing';
    end if;
  end if;
  if pid is null then
    insert into public.products (category_id, slug, name) values ((p ->> 'category_id')::uuid, p ->> 'slug', p ->> 'name') returning id into pid;
  end if;
  update public.products set category_id = (p ->> 'category_id')::uuid, slug = p ->> 'slug', name = p ->> 'name',
    brand = coalesce(nullif(p ->> 'brand', ''), 'MIDNATURE'), short_description = nullif(p ->> 'short_description', ''),
    description = nullif(p ->> 'description', ''), ingredients = nullif(p ->> 'ingredients', ''), storage_info = nullif(p ->> 'storage_info', ''), shelf_life = nullif(p ->> 'shelf_life', ''),
    status = p ->> 'status', badge = nullif(p ->> 'badge', ''), origin = nullif(p ->> 'origin', ''), club_only = coalesce((p ->> 'club_only')::boolean, false), video_url = nullif(p ->> 'video_url', ''), is_featured = (p ->> 'is_featured')::boolean,
    sort_order = coalesce((p ->> 'sort_order')::integer, 0), hsn_code = nullif(p ->> 'hsn_code', ''), gst_rate = (p ->> 'gst_rate')::numeric,
    seo_title = nullif(p ->> 'seo_title', ''), seo_description = nullif(p ->> 'seo_description', ''),
    archived_at = case when p ->> 'status' = 'draft' then archived_at end
  where id = pid;
  if not found then raise exception 'Product not found'; end if;

  for v, n in select x, o from jsonb_array_elements(p -> 'variants') with ordinality y(x, o) loop
    vid := nullif(v ->> 'id', '')::uuid;
    if vid is null then
      insert into public.product_variants (product_id, label, sku, mrp_paise, selling_price_paise, discount_kind, discount_value, weight_grams, is_active, sort_order)
      values (pid, v ->> 'label', v ->> 'sku', (v ->> 'mrp_paise')::integer, (v ->> 'selling_price_paise')::integer, v ->> 'discount_kind',
        (v ->> 'discount_value')::integer, (v ->> 'weight_grams')::integer, (v ->> 'is_active')::boolean, n) returning id into vid;
    else
      update public.product_variants set label = v ->> 'label', sku = v ->> 'sku', mrp_paise = (v ->> 'mrp_paise')::integer,
        selling_price_paise = (v ->> 'selling_price_paise')::integer, discount_kind = v ->> 'discount_kind',
        discount_value = (v ->> 'discount_value')::integer, weight_grams = (v ->> 'weight_grams')::integer,
        is_active = (v ->> 'is_active')::boolean, sort_order = n where id = vid and product_id = pid;
    end if;
    update public.inventory set low_stock_at = coalesce((v ->> 'low_stock_at')::integer, 5) where variant_id = vid;
    keep := keep || vid;
  end loop;
  for old in select id from public.product_variants where product_id = pid and id <> all (keep) loop
    begin
      delete from public.product_variants where id = old.id;
    exception when foreign_key_violation then
      -- it has stock history, so it is taken off sale instead
      update public.product_variants set is_active = false where id = old.id;
    end;
  end loop;

  delete from public.product_images where product_id = pid;
  insert into public.product_images (product_id, url, alt, sort_order)
  select pid, x ->> 'url', coalesce(x ->> 'alt', ''), o from jsonb_array_elements(p -> 'images') with ordinality y(x, o);
  return pid;
end $$;
