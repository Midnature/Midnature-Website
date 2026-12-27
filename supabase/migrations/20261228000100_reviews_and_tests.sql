-- MIDNATURE: reviews as soon as an order is confirmed, an editing desk for them, and test orders kept out of every count.
-- No order, payment, stock or price that exists is changed. Test orders stay on record, marked as tests.

-- One review for each product in each order, where it was one for each product ever.
alter table public.reviews drop constraint reviews_user_id_product_id_key;

create or replace function public.submit_review(p_order uuid, p_product uuid, p_name text, p_location text, p_rating integer, p_body text, p_image text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r uuid;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.kind <> 'goods' or o.status not in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered') then
    raise exception 'You can review a product once its order is confirmed' using errcode = 'P0001';
  end if;
  if o.is_test then raise exception 'This was a test order, so it can''t be reviewed' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.order_items where order_id = p_order and product_id = p_product and quantity > refunded_quantity) then
    raise exception 'That product isn''t part of this order' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews where order_id = p_order and product_id = p_product) then
    raise exception 'You''ve already reviewed this product' using errcode = 'P0001';
  end if;
  insert into public.reviews (user_id, order_id, product_id, display_name, location, rating, body, image_url)
  values (o.user_id, p_order, p_product, p_name, nullif(p_location, ''), p_rating, p_body, nullif(p_image, '')) returning id into r;
  return r;
end $$;

-- Corrects the words or takes the photo away. The stars are the customer's alone. The activity log keeps what it said before.
create function public.admin_edit_review(p_id uuid, p_name text, p_location text, p_body text, p_drop_photo boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.reviews set display_name = trim(p_name), location = nullif(trim(p_location), ''), body = trim(p_body),
    image_url = case when p_drop_photo then null else image_url end where id = p_id;
  if not found then raise exception 'That review no longer exists'; end if;
end $$;
revoke execute on function public.admin_edit_review(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.admin_edit_review(uuid, text, text, text, boolean) to authenticated;

create or replace function public.admin_reviews() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
    select v.id, v.display_name, v.location, v.image_url, v.rating, v.body, v.status, v.created_at, jsonb_build_object('id', p.id, 'name', p.name) as product,
      case when o.id is not null then jsonb_build_object('id', o.id, 'order_number', o.order_number, 'customer', o.shipping_address ->> 'full_name', 'status', o.status) end as "order"
    from public.reviews v join public.products p on p.id = v.product_id left join public.orders o on o.id = v.order_id order by v.created_at desc limit 500) x);
end $$;

-- Orders paid with test keys: out of the to-do list, customers, coupons and registers too. (Money and order counts already left them out.)
do $patch$
declare p record; d text; n integer;
begin
  for p in select * from (values
    ('private.orders_list(date,date)', 'o.status not in (''expired'', ''pending_payment'')', 'o.status not in (''expired'', ''pending_payment'') and not o.is_test', 1),
    ('private.document_register(date,date)', 'where d.kind in (''invoice'', ''credit_note'')', 'where not o.is_test and d.kind in (''invoice'', ''credit_note'')', 1),
    ('private.customers_list()', 'from public.orders where status not in', 'from public.orders where not is_test and status not in', 1),
    ('public.admin_attention()', 'from public.orders where status', 'from public.orders where not is_test and status', 4),
    ('public.admin_attention()', 'from public.refunds where status = ''pending''', 'from public.refunds r where r.status = ''pending'' and not exists (select 1 from public.orders t where t.id = r.order_id and t.is_test)', 1),
    ('public.admin_coupon_usage()', 'where o.coupon_code is not null', 'where not o.is_test and o.coupon_code is not null', 1)
  ) as v (f, a, b, times) loop
    d := pg_get_functiondef(p.f::regprocedure);
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> p.times then raise exception '% is not as expected (% found)', p.f, n; end if;
    execute replace(d, p.a, p.b);
  end loop;
  -- a test order doesn't use up a first-order code
  select pg_get_functiondef(oid) into strict d from pg_proc where pronamespace = 'private'::regnamespace and proname = 'price_cart';
  n := (length(d) - length(replace(d, 'where o.status not in (''expired'', ''cancelled'')', ''))) / length('where o.status not in (''expired'', ''cancelled'')');
  if n <> 2 then raise exception 'price_cart is not as expected (% found)', n; end if;
  execute replace(d, 'where o.status not in (''expired'', ''cancelled'')', 'where not o.is_test and o.status not in (''expired'', ''cancelled'')');
end $patch$;
