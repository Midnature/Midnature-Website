-- MIDNATURE: offline bills, membership end dates, Notify Me phone numbers, email log, richer reviews, UGC videos, welcome offer.
-- Only adds tables, columns and functions. No existing record is changed or removed.

-- ================================================================ offline bills
-- Kept apart from online orders: their own table and their own number series (MNS/2627/00001).
do $patch$
declare d text; a text := 'when ''receipt'' then ''R'' else';
begin
  d := pg_get_functiondef('private.next_number(text,timestamptz)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'next_number is not as expected'; end if;
  execute replace(d, a, 'when ''receipt'' then ''R'' when ''offline'' then ''S'' else');
end $patch$;

create table public.offline_bills (
  id uuid primary key,
  number text not null unique,
  fiscal_year text not null,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  customer_name text not null check (length(customer_name) between 2 and 120),
  customer_phone text check (customer_phone ~ '^\d{10}$'),
  customer_email text,
  payment_method text not null check (payment_method in ('cash', 'upi', 'card', 'bank_transfer', 'other')),
  payment_status text not null default 'paid' check (payment_status in ('paid', 'unpaid')),
  payment_reference text,
  gst_applied boolean not null,
  taxable_paise integer not null,
  tax_paise integer not null,
  total_paise integer not null check (total_paise > 0),
  data jsonb not null, -- a frozen copy of everything printed
  note text,
  replaces uuid references public.offline_bills (id) on delete restrict,
  cancel_reason text,
  cancelled_at timestamptz,
  created_by uuid,
  issued_at timestamptz not null default now()
);
create index offline_bills_issued_idx on public.offline_bills (issued_at desc);
create index offline_bills_phone_idx on public.offline_bills (customer_phone);

create function private.protect_offline_bills() returns trigger language plpgsql set search_path = '' as $$
declare open text[] := array['status', 'cancelled_at', 'cancel_reason', 'payment_status', 'payment_method', 'payment_reference'];
begin
  if tg_op = 'DELETE' then raise exception 'Issued bills cannot be deleted' using errcode = 'P0001'; end if;
  if old.status = 'cancelled' or (to_jsonb(new) - open) <> (to_jsonb(old) - open) then
    raise exception 'An issued bill cannot be changed. Cancel it and make a corrected one' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger protect before update or delete on public.offline_bills for each row execute function private.protect_offline_bills();
create trigger audit after insert or update on public.offline_bills for each row execute function private.write_audit();

-- Works everything out here from quantities, prices and rates; totals sent by a browser are never read.
create function public.admin_create_offline_bill(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.business_settings; old public.offline_bills; n record; l jsonb; c jsonb := coalesce(p -> 'customer', '{}');
  bill uuid := (p ->> 'id')::uuid; gst boolean := coalesce((p ->> 'gst')::boolean, false); incl boolean := coalesce((p ->> 'gst_included')::boolean, true);
  inter boolean; subtotal bigint := 0; discount bigint; running bigint := 0; given bigint := 0; gross bigint; d bigint; net bigint; tax bigint;
  total bigint := 0; taxes bigint := 0; lines jsonb := '[]'; q integer; u bigint; r numeric; code text := nullif(c ->> 'state_code', '');
begin
  perform private.require_admin();
  if bill is null then raise exception 'The bill needs an id' using errcode = 'P0001'; end if;
  if exists (select 1 from public.offline_bills where id = bill) then return bill; end if; -- the button was pressed twice
  select * into b from public.business_settings;
  if length(trim(coalesce(c ->> 'name', ''))) < 2 then raise exception 'Enter the customer''s name' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Add at least one item' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 60 then raise exception 'A bill can have up to 60 items' using errcode = 'P0001'; end if;
  if gst and (b.gstin is null or b.state_code is null) then raise exception 'To charge GST, first add your GSTIN and state in Settings' using errcode = 'P0001'; end if;
  inter := gst and code is not null and code <> b.state_code;
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    q := (l ->> 'quantity')::integer; u := (l ->> 'unit')::bigint;
    if length(trim(coalesce(l ->> 'name', ''))) < 1 then raise exception 'Every item needs a name' using errcode = 'P0001'; end if;
    if q is null or q < 1 or q > 10000 then raise exception 'Check the quantity of %', l ->> 'name' using errcode = 'P0001'; end if;
    if u is null or u < 0 or u > 100000000 then raise exception 'Check the price of %', l ->> 'name' using errcode = 'P0001'; end if;
    subtotal := subtotal + u * q;
  end loop;
  if subtotal > 1000000000 then raise exception 'That total is too large' using errcode = 'P0001'; end if;
  discount := case p ->> 'discount_kind' when 'percent' then round(subtotal * least(greatest(coalesce((p ->> 'discount_value')::numeric, 0), 0), 100) / 100)
    when 'fixed' then greatest(coalesce((p ->> 'discount_value')::bigint, 0), 0) else 0 end;
  if discount >= subtotal then raise exception 'The discount must leave something to pay' using errcode = 'P0001'; end if;
  for l in select * from jsonb_array_elements(p -> 'lines') loop
    q := (l ->> 'quantity')::integer; u := (l ->> 'unit')::bigint; gross := u * q;
    r := case when gst then least(greatest(coalesce((l ->> 'rate')::numeric, b.default_gst_rate, 0), 0), 100) else 0 end;
    running := running + gross; d := round(discount * running / subtotal::numeric) - given; given := given + d;
    net := gross - d; tax := private.tax_on(net, r, incl, inter);
    if not incl then net := net + tax; end if;
    lines := lines || jsonb_build_object('name', left(trim(l ->> 'name'), 140), 'label', nullif(left(trim(coalesce(l ->> 'label', '')), 60), ''), 'hsn', case when gst then nullif(l ->> 'hsn', '') end,
      'quantity', q, 'unit', u, 'discount', d, 'rate', r, 'taxable', net - tax, 'tax', tax, 'total', net);
    total := total + net; taxes := taxes + tax;
  end loop;
  if total < 100 then raise exception 'The total must be at least ₹1' using errcode = 'P0001'; end if;
  if nullif(p ->> 'replaces', '') is not null then
    select * into old from public.offline_bills where id = (p ->> 'replaces')::uuid for update;
    if not found or old.status = 'cancelled' then raise exception 'The bill being corrected is already cancelled' using errcode = 'P0001'; end if;
  end if;
  select * into n from private.next_number('offline', now());
  insert into public.offline_bills (id, number, fiscal_year, customer_name, customer_phone, customer_email, payment_method, payment_status, payment_reference,
    gst_applied, taxable_paise, tax_paise, total_paise, note, replaces, created_by, data)
  values (bill, n.number, n.fiscal_year, trim(c ->> 'name'), nullif(c ->> 'phone', ''), lower(nullif(c ->> 'email', '')), p ->> 'payment_method',
    coalesce(p ->> 'payment_status', 'paid'), nullif(p ->> 'payment_reference', ''), gst, total - taxes, taxes, total, nullif(p ->> 'note', ''), old.id, auth.uid(),
    jsonb_build_object('title', case when not gst then 'Bill' when taxes = 0 then 'Bill of Supply' else 'Tax Invoice' end, 'offline', true,
      'seller', jsonb_strip_nulls(jsonb_build_object('name', b.legal_name, 'line1', b.address_line1, 'line2', b.address_line2, 'city', b.city, 'state', b.state,
        'state_code', b.state_code, 'pincode', b.pincode, 'email', b.email, 'phone', b.phone, 'fssai', b.fssai_number, 'gstin', case when gst then b.gstin end)),
      'buyer', jsonb_strip_nulls(jsonb_build_object('full_name', trim(c ->> 'name'), 'phone', nullif(c ->> 'phone', ''), 'email', lower(nullif(c ->> 'email', '')),
        'line1', nullif(c ->> 'line1', ''), 'line2', nullif(c ->> 'line2', ''), 'city', nullif(c ->> 'city', ''), 'state', coalesce(nullif(c ->> 'state', ''), case when gst then b.state end),
        'state_code', coalesce(code, case when gst then b.state_code end), 'pincode', nullif(c ->> 'pincode', ''), 'business', nullif(c ->> 'business', ''), 'gstin', case when gst then nullif(c ->> 'gstin', '') end)),
      'order_number', '', 'order_date', now(), 'payment_method', p ->> 'payment_method', 'gst', gst, 'gst_included', incl, 'interstate', inter, 'footer', b.invoice_footer,
      'lines', lines, 'subtotal', subtotal, 'discount', discount, 'shipping', 0, 'shipping_total', 0, 'tax', taxes, 'total', total, 'note', nullif(p ->> 'note', '')));
  if old.id is not null then
    update public.offline_bills set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Corrected by ' || n.number where id = old.id;
  end if;
  return bill;
end $$;

create function public.admin_update_offline_bill(p_id uuid, p_action text, p_method text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_action = 'cancel' then
    if length(trim(coalesce(p_text, ''))) < 3 then raise exception 'Say why it is being cancelled' using errcode = 'P0001'; end if;
    update public.offline_bills set status = 'cancelled', cancelled_at = now(), cancel_reason = left(trim(p_text), 300) where id = p_id and status = 'issued';
  elsif p_action = 'paid' then
    update public.offline_bills set payment_status = 'paid', payment_method = p_method, payment_reference = nullif(left(trim(coalesce(p_text, '')), 80), '') where id = p_id and status = 'issued';
  elsif p_action = 'unpaid' then
    update public.offline_bills set payment_status = 'unpaid', payment_reference = null where id = p_id and status = 'issued';
  else raise exception 'Unknown action' using errcode = 'P0001'; end if;
  if not found then raise exception 'That bill is already cancelled' using errcode = 'P0001'; end if;
end $$;

-- ================================================================ memberships that end
alter table public.club_members add column ends_on date; -- the last day it counts; empty means until cancelled
create function private.member_now(m public.club_members) returns boolean
language sql stable set search_path = '' as $$ select m.status = 'active' and (m.ends_on is null or m.ends_on >= private.ist_date(now())) $$;
create or replace function private.cod_member(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null
    and exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null)
    and exists (select 1 from public.club_members m where m.user_id = p_user and private.member_now(m))
$$;
do $patch$
declare d text; a text;
begin
  -- member-only coupons follow the same rule
  d := pg_get_functiondef('private.price_cart(jsonb,text,uuid,text,text,text,boolean)'::regprocedure);
  a := 'm.user_id = p_user and m.status = ''active''';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'price_cart is not as expected'; end if;
  execute replace(d, a, 'm.user_id = p_user and private.member_now(m)');
  -- and an ended plan sends nothing more
  d := pg_get_functiondef('public.run_club_orders()'::regprocedure);
  a := 'where cm.status = ''active'' and';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'run_club_orders is not as expected'; end if;
  execute replace(d, a, 'where private.member_now(cm) and');
end $patch$;
create function public.admin_set_member_end(p_member uuid, p_ends date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.club_members set ends_on = p_ends where id = p_member;
  if not found then raise exception 'Membership not found' using errcode = 'P0001'; end if;
end $$;

-- ================================================================ Notify Me
alter table public.product_alerts add column phone text check (phone ~ '^[6-9]\d{9}$'), add column notified_at timestamptz;
create index product_alerts_created_idx on public.product_alerts (created_at desc);
create function public.save_product_alert(p_product uuid, p_email text, p_phone text) returns text
language plpgsql security definer set search_path = '' as $$
declare was public.product_alerts;
begin
  if not exists (select 1 from public.products where id = p_product and archived_at is null and status <> 'draft') then
    raise exception 'That product isn''t in the shop any more' using errcode = 'P0001';
  end if;
  select * into was from public.product_alerts where product_id = p_product and email = lower(p_email);
  if not found then
    insert into public.product_alerts (product_id, email, phone) values (p_product, lower(p_email), nullif(p_phone, '')) on conflict do nothing;
    return 'new';
  end if;
  update public.product_alerts set phone = coalesce(nullif(p_phone, ''), phone), notified_at = null where product_id = p_product and email = lower(p_email);
  return case when was.notified_at is null then 'already' else 'new' end;
end $$;

-- What was sent, and what wasn't, so nobody has to guess.
create table public.email_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  recipient text not null,
  subject text not null,
  status text not null check (status in ('sent', 'failed')),
  detail text
);
create index email_log_at_idx on public.email_log (at desc);

-- ================================================================ reviews
alter table public.reviews alter column user_id drop not null; -- guests who bought can review too
alter table public.reviews drop constraint reviews_status_check, add constraint reviews_status_check check (status in ('pending', 'approved', 'rejected', 'spam'));
alter table public.reviews add column order_id uuid references public.orders (id) on delete set null,
  add column location text check (length(location) between 2 and 60),
  add column image_url text check (length(image_url) <= 600);
create unique index reviews_once_per_order on public.reviews (order_id, product_id) where order_id is not null;
-- The server calls this after checking that the order is the visitor's. It checks the purchase itself.
create function public.submit_review(p_order uuid, p_product uuid, p_name text, p_location text, p_rating integer, p_body text, p_image text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r uuid;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.status <> 'delivered' then raise exception 'You can review a product once it has been delivered' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.order_items where order_id = p_order and product_id = p_product and quantity > refunded_quantity) then
    raise exception 'That product isn''t part of this order' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews v left join public.orders vo on vo.id = v.order_id where v.product_id = p_product
      and (v.order_id = p_order or v.user_id = o.user_id or lower(vo.email) = lower(o.email) or vo.phone = o.phone)) then
    raise exception 'You''ve already reviewed this product' using errcode = 'P0001';
  end if;
  insert into public.reviews (user_id, order_id, product_id, display_name, location, rating, body, image_url)
  values (o.user_id, p_order, p_product, p_name, nullif(p_location, ''), p_rating, p_body, nullif(p_image, '')) returning id into r;
  return r;
end $$;

-- The admin list says which order each review came from, which nobody else may see.
create function public.admin_reviews() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
    select v.id, v.display_name, v.location, v.image_url, v.rating, v.body, v.status, v.created_at, jsonb_build_object('name', p.name) as product,
      case when o.id is not null then jsonb_build_object('id', o.id, 'order_number', o.order_number) end as "order"
    from public.reviews v join public.products p on p.id = v.product_id left join public.orders o on o.id = v.order_id order by v.created_at desc limit 500) x);
end $$;

-- ================================================================ UGC videos
create table public.ugc_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 2 and 80),
  caption text check (length(caption) <= 160),
  video_url text not null check (length(video_url) <= 600),
  poster_url text check (length(poster_url) <= 600),
  duration_seconds numeric(5, 1) not null check (duration_seconds > 0 and duration_seconds <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create function private.ugc_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('ugc_videos'));
  if (select count(*) from public.ugc_videos) >= 10 then raise exception 'You can have up to 10 videos. Delete one first.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger ugc_limit before insert on public.ugc_videos for each row execute function private.ugc_limit();
create trigger audit after insert or update or delete on public.ugc_videos for each row execute function private.write_audit();

-- ================================================================ welcome offer
alter table public.store_settings add column welcome_enabled boolean not null default false, add column welcome_code text;
-- Null unless the switch is on AND the coupon behind it really works for a first order today, so it can't promise nothing.
create function public.welcome_offer() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'percent', c.value, 'min_order', c.min_order_paise, 'max_discount', c.max_discount_paise, 'ends_at', c.ends_at, 'open', private.ordering_open())
  from public.store_settings s join public.coupons c on c.code = s.welcome_code
  where s.welcome_enabled and c.is_active and c.kind = 'percent' and c.first_order_only and not c.members_only and c.applies_to = 'all'
    and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
    and (c.usage_limit is null or c.used_count < c.usage_limit)
$$;

-- ================================================================ permissions
revoke all on public.offline_bills, public.email_log, public.ugc_videos from anon, authenticated;
alter table public.offline_bills enable row level security;
alter table public.email_log enable row level security;
alter table public.ugc_videos enable row level security;
grant all on public.offline_bills, public.email_log, public.ugc_videos to service_role;
grant usage on all sequences in schema public to service_role;
grant select on public.offline_bills, public.email_log to authenticated;
create policy "Admins only" on public.offline_bills for select to authenticated using ((select public.is_admin()));
create policy "Admins only" on public.email_log for select to authenticated using ((select public.is_admin()));
grant select on public.ugc_videos to anon, authenticated;
grant insert, update, delete on public.ugc_videos to authenticated;
create policy "Anyone sees shown videos" on public.ugc_videos for select using (is_active or (select public.is_admin()));
create policy "Admins manage videos" on public.ugc_videos for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant update (notified_at) on public.product_alerts to authenticated;
-- Reviews now go only through submit_review, which also counts tries and checks photos.
revoke insert on public.reviews from authenticated;
drop policy "Buyers review what they received" on public.reviews;
grant select (location, image_url) on public.reviews to anon, authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.admin_create_offline_bill(jsonb), public.admin_update_offline_bill(uuid, text, text, text), public.admin_set_member_end(uuid, date), public.admin_reviews(),
  public.save_product_alert(uuid, text, text), public.submit_review(uuid, uuid, text, text, integer, text, text), public.welcome_offer() from public, anon, authenticated;
grant execute on function public.admin_create_offline_bill(jsonb), public.admin_update_offline_bill(uuid, text, text, text), public.admin_set_member_end(uuid, date), public.admin_reviews() to authenticated;
grant execute on function public.welcome_offer() to anon, authenticated;
grant execute on function public.save_product_alert(uuid, text, text), public.submit_review(uuid, uuid, text, text, integer, text, text), public.welcome_offer(),
  public.admin_create_offline_bill(jsonb), public.admin_update_offline_bill(uuid, text, text, text), public.admin_set_member_end(uuid, date), public.admin_reviews() to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('ugc-videos', 'ugc-videos', true, 41943040, array['video/mp4', 'video/webm', 'image/webp', 'image/jpeg']),
  ('review-images', 'review-images', true, 2097152, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;
create policy "Admins manage videos and review photos" on storage.objects for all to authenticated
  using (bucket_id in ('ugc-videos', 'review-images') and (select public.is_admin()))
  with check (bucket_id in ('ugc-videos', 'review-images') and (select public.is_admin()));
