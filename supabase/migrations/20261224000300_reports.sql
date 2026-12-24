-- MIDNATURE: reports. Every figure is added up from issued documents, stock history and expenses,
-- so each total can be traced back to the records behind it. Dates are Indian dates.

-- One row per invoice or credit-note line; credit notes are negative.
create function private.tax_lines(p_from date, p_to date)
returns table (document_id uuid, kind text, order_id uuid, hsn text, name text, label text, sku text, rate numeric, quantity integer,
  taxable bigint, tax bigint, total bigint, interstate boolean, place text, place_name text, business boolean, gst boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.kind, d.order_id, l ->> 'hsn', l ->> 'name', l ->> 'label', l ->> 'sku', (l ->> 'rate')::numeric,
    x.sign * (l ->> 'quantity')::integer, x.sign * (l ->> 'taxable')::bigint, x.sign * (l ->> 'tax')::bigint, x.sign * (l ->> 'total')::bigint,
    (d.data ->> 'interstate')::boolean, d.data #>> '{buyer,state_code}', d.data #>> '{buyer,state}', d.data #>> '{buyer,gstin}' is not null, d.gst_applied
  from public.documents d
  cross join lateral (select case d.kind when 'credit_note' then -1 else 1 end as sign) x
  cross join lateral jsonb_array_elements(d.data -> 'lines' || case
    when d.kind = 'invoice' and (d.data ->> 'shipping_total')::bigint > 0 then jsonb_build_array(jsonb_build_object(
      'name', 'Delivery', 'quantity', 0, 'rate', d.data -> 'shipping_rate', 'tax', d.data -> 'shipping_tax', 'total', d.data -> 'shipping_total',
      'taxable', (d.data ->> 'shipping_total')::bigint - (d.data ->> 'shipping_tax')::bigint))
    else '[]'::jsonb end) l
  where d.kind in ('invoice', 'credit_note') and d.status = 'issued'
    and private.ist_date(d.issued_at) between p_from and p_to
$$;

create function private.summary(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with inv as (
    select count(*) n, coalesce(sum(total_paise), 0) total, coalesce(sum(tax_paise), 0) tax,
      coalesce(sum((data ->> 'discount')::bigint), 0) discount
    from public.documents where kind = 'invoice' and status = 'issued' and private.ist_date(issued_at) between p_from and p_to
  ), cn as (
    select count(*) n, coalesce(sum(total_paise), 0) total, coalesce(sum(tax_paise), 0) tax
    from public.documents where kind = 'credit_note' and status = 'issued' and private.ist_date(issued_at) between p_from and p_to
  ), mv as (
    select m.*, exists (select 1 from public.documents d where d.order_id = m.order_id and d.kind = 'invoice' and d.status = 'cancelled') as void
    from public.stock_movements m where private.ist_date(m.created_at) between p_from and p_to
  ), st as (
    select
      coalesce(round(-sum(stock_change * coalesce(unit_cost_paise, 0))
        filter (where reason in ('sale', 'sale_reversed', 'return_restocked') and not void)), 0) cogs,
      coalesce(-sum(stock_change) filter (where reason in ('sale', 'sale_reversed', 'return_restocked') and not void and unit_cost_paise is null), 0) no_cost,
      coalesce(round(sum(case
        when reason in ('damaged', 'damaged_recovered', 'correction') then -stock_change * coalesce(unit_cost_paise, 0)
        when reason = 'return_damaged' and void then damaged_change * coalesce(unit_cost_paise, 0)
        else 0 end)), 0) losses
    from mv
  ), ex as (
    select coalesce(sum(amount_paise - claimable_gst_paise), 0) total from public.expenses
    where voided_at is null and spent_on between p_from and p_to
  ), pay as (
    select coalesce(sum(amount_paise), 0) received, coalesce(sum(fee_paise), 0) fees from public.payments
    where private.ist_date(received_at) between p_from and p_to
  ), ref as (
    select coalesce(sum(amount_paise), 0) total from public.refunds
    where status = 'completed' and private.ist_date(completed_at) between p_from and p_to
  ), ord as (
    select count(*) filter (where status not in ('expired', 'pending_payment')) placed,
      count(*) filter (where status in ('confirmed', 'processing', 'packed', 'on_hold')) pending,
      count(*) filter (where status in ('shipped', 'out_for_delivery')) shipped,
      count(*) filter (where status in ('delivered', 'returned')) completed,
      count(*) filter (where status = 'cancelled') cancelled
    from public.orders where private.ist_date(created_at) between p_from and p_to
  ), f as (
    select inv.total - inv.tax - cn.total + cn.tax as net_sales from inv, cn
  )
  select jsonb_build_object('from', p_from, 'to', p_to,
    'invoices', inv.n, 'invoiced', inv.total, 'invoiced_tax', inv.tax, 'discounts', inv.discount,
    'credit_notes', cn.n, 'credited', cn.total, 'credited_tax', cn.tax,
    'net_sales', f.net_sales, 'cogs', st.cogs, 'units_without_cost', st.no_cost,
    'gross_profit', f.net_sales - st.cogs, 'stock_losses', st.losses, 'gateway_fees', pay.fees, 'expenses', ex.total,
    'net_profit', f.net_sales - st.cogs - st.losses - pay.fees - ex.total,
    'payments_received', pay.received, 'refunds_paid', ref.total,
    'orders', ord.placed, 'orders_pending', ord.pending, 'orders_shipped', ord.shipped, 'orders_completed', ord.completed,
    'orders_cancelled', ord.cancelled)
  from inv, cn, st, ex, pay, ref, ord, f
$$;

create function private.sales_by_product(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sales desc), '[]') from (
    select l.name, l.label, sum(l.quantity) units, sum(l.taxable) sales, sum(l.tax) tax, sum(l.total) total
    from private.tax_lines(p_from, p_to) l where l.name <> 'Delivery' group by 1, 2) t
$$;

create function private.sales_by_day(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]') from (
    select private.ist_date(issued_at) as day, count(*) filter (where kind = 'invoice') invoices,
      sum(case kind when 'invoice' then total_paise else 0 end) invoiced,
      sum(case kind when 'credit_note' then total_paise else 0 end) credited,
      sum(case kind when 'invoice' then tax_paise else -tax_paise end) tax,
      sum(case kind when 'invoice' then total_paise - tax_paise else tax_paise - total_paise end) net_sales
    from public.documents where kind in ('invoice', 'credit_note') and status = 'issued'
      and private.ist_date(issued_at) between p_from and p_to group by 1) t
$$;

create function private.gst_report(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with l as materialized (
    select *, case when interstate then tax else 0 end igst, case when interstate then 0 else tax / 2 end half
    from private.tax_lines(p_from, p_to) where gst)
  select jsonb_build_object(
    'by_rate', (select coalesce(jsonb_agg(to_jsonb(t) order by t.rate), '[]') from (select rate, sum(taxable) taxable, sum(half) cgst, sum(half) sgst,
      sum(igst) igst, sum(tax) tax, sum(total) total from l group by 1) t),
    'by_hsn', (select coalesce(jsonb_agg(to_jsonb(t) order by t.hsn, t.rate), '[]') from (select coalesce(hsn, case when name = 'Delivery' then 'Delivery' else 'Not set' end) hsn, rate,
      sum(quantity) units, sum(taxable) taxable, sum(half) cgst, sum(half) sgst, sum(igst) igst, sum(total) total from l group by 1, 2) t),
    'by_state', (select coalesce(jsonb_agg(to_jsonb(t) order by t.state, t.rate), '[]') from (select place_name state, place state_code,
      business, rate, sum(taxable) taxable, sum(half) cgst, sum(half) sgst, sum(igst) igst, sum(total) total from l group by 1, 2, 3, 4) t),
    'non_gst_sales', (select coalesce(sum(total), 0) from private.tax_lines(p_from, p_to) where not gst))
$$;

create function private.document_register(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'number', d.number, 'date', private.ist_date(d.issued_at), 'order_number', o.order_number,
    'customer', d.data #>> '{buyer,full_name}', 'gstin', d.data #>> '{buyer,gstin}', 'state', d.data #>> '{buyer,state}',
    'against', d.data ->> 'invoice_number', 'taxable', d.taxable_paise, 'tax', d.tax_paise,
    'cgst', case when (d.data ->> 'interstate')::boolean then 0 else d.tax_paise / 2 end,
    'sgst', case when (d.data ->> 'interstate')::boolean then 0 else d.tax_paise / 2 end,
    'igst', case when (d.data ->> 'interstate')::boolean then d.tax_paise else 0 end,
    'total', d.total_paise, 'status', d.status) order by d.issued_at, d.number), '[]')
  from public.documents d join public.orders o on o.id = d.order_id
  where d.kind in ('invoice', 'credit_note') and private.ist_date(d.issued_at) between p_from and p_to
$$;

create function private.orders_list(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('order_number', o.order_number, 'date', private.ist_date(o.created_at), 'status', o.status,
    'customer', o.shipping_address ->> 'full_name', 'email', o.email, 'phone', o.phone, 'city', o.shipping_address ->> 'city',
    'state', o.shipping_address ->> 'state', 'pincode', o.shipping_address ->> 'pincode',
    'items', (select string_agg(quantity || ' x ' || product_name || ' (' || variant_label || ')', ', ') from public.order_items where order_id = o.id),
    'payment_method', o.payment_method, 'payment_status', o.payment_status, 'coupon', o.coupon_code,
    'subtotal', o.subtotal_paise, 'discount', o.discount_paise, 'delivery', o.shipping_paise, 'tax', o.tax_paise,
    'total', o.total_paise, 'refunded', o.refunded_paise, 'courier', o.courier, 'tracking', o.tracking_number) order by o.created_at), '[]')
  from public.orders o where private.ist_date(o.created_at) between p_from and p_to and o.status not in ('expired', 'pending_payment')
$$;

create function private.expenses_list(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', e.spent_on, 'category', c.name, 'description', e.description, 'vendor', e.vendor,
    'amount', e.amount_paise, 'claimable_gst', e.claimable_gst_paise, 'cost', e.amount_paise - e.claimable_gst_paise,
    'payment_method', e.payment_method, 'reference', e.reference) order by e.spent_on, e.created_at), '[]')
  from public.expenses e join public.expense_categories c on c.id = e.category_id
  where e.voided_at is null and e.spent_on between p_from and p_to
$$;

create function private.inventory_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('product', p.name, 'size', v.label, 'sku', v.sku, 'stock', i.stock, 'reserved', i.reserved,
    'available', i.stock - i.reserved, 'damaged', i.damaged, 'unavailable', i.unavailable, 'low_stock_at', i.low_stock_at,
    'low', i.stock - i.reserved <= i.low_stock_at, 'avg_cost', round(i.avg_cost_paise), 'value', round(i.stock * i.avg_cost_paise),
    'variant_id', v.id, 'product_id', p.id) order by p.name, v.sort_order), '[]')
  from public.inventory i join public.product_variants v on v.id = i.variant_id join public.products p on p.id = v.product_id
  where p.archived_at is null
$$;

-- Customers are matched by email, so guest orders and account orders count together.
create function private.customers_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with o as (
    select lower(email) email, count(*) orders, min(created_at) first_order, max(created_at) last_order,
      sum(case when payment_status <> 'unpaid' then total_paise - refunded_paise else 0 end) spent,
      sum(refunded_paise) refunded, (array_agg(shipping_address order by created_at desc))[1] addr, (array_agg(phone order by created_at desc))[1] phone
    from public.orders where status not in ('expired', 'pending_payment', 'cancelled') group by 1)
  select coalesce(jsonb_agg(jsonb_build_object('email', coalesce(o.email, lower(p.email)), 'name', coalesce(nullif(p.full_name, ''), o.addr ->> 'full_name'),
    'phone', coalesce(nullif(p.phone, ''), o.phone), 'city', o.addr ->> 'city', 'state', o.addr ->> 'state', 'has_account', p.id is not null,
    'orders', coalesce(o.orders, 0), 'repeat', coalesce(o.orders, 0) > 1, 'spent', coalesce(o.spent, 0), 'refunded', coalesce(o.refunded, 0),
    'first_order', private.ist_date(o.first_order), 'last_order', private.ist_date(o.last_order), 'joined', private.ist_date(p.created_at))
    order by coalesce(o.spent, 0) desc, coalesce(o.email, p.email)), '[]')
  from o full join public.profiles p on lower(p.email) = o.email
$$;

create function public.admin_report(p_from date, p_to date, p_sections text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare out jsonb := '{}'; s text;
begin
  perform private.require_admin();
  if p_from > p_to then raise exception 'The start date is after the end date'; end if;
  if p_to - p_from > 1100 then raise exception 'Choose a period of three years or less'; end if;
  foreach s in array p_sections loop
    out := out || jsonb_build_object(s, case s
      when 'summary' then private.summary(p_from, p_to)
      when 'days' then private.sales_by_day(p_from, p_to)
      when 'products' then private.sales_by_product(p_from, p_to)
      when 'gst' then private.gst_report(p_from, p_to)
      when 'documents' then private.document_register(p_from, p_to)
      when 'orders' then private.orders_list(p_from, p_to)
      when 'expenses' then private.expenses_list(p_from, p_to)
      when 'inventory' then private.inventory_list()
      when 'customers' then private.customers_list()
    end);
  end loop;
  return out;
end $$;

create function public.admin_months(p_count integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m date; out jsonb := '[]';
begin
  perform private.require_admin();
  for m in select generate_series(date_trunc('month', private.ist_date(now())) - make_interval(months => least(p_count, 36) - 1),
      date_trunc('month', private.ist_date(now())), interval '1 month')::date loop
    out := out || private.summary(m, (m + interval '1 month - 1 day')::date);
  end loop;
  return out;
end $$;

create function public.admin_attention() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'to_ship', (select count(*) from public.orders where status in ('confirmed', 'processing', 'packed')),
    'on_hold', (select count(*) from public.orders where status = 'on_hold'),
    'refund_due', (select count(*) from public.orders where status = 'cancelled' and payment_status in ('paid', 'partially_refunded')),
    'refunds_pending', (select count(*) from public.refunds where status = 'pending'),
    'cod_due', (select count(*) from public.orders where status = 'delivered' and payment_status = 'unpaid'),
    'low_stock', (select count(*) from jsonb_array_elements(private.inventory_list()) x where (x ->> 'low')::boolean),
    'enquiries', (select count(*) from public.contact_enquiries where status = 'new'),
    'reviews', (select count(*) from public.reviews where status = 'pending'),
    'support', (select count(*) from public.support_tickets where status = 'open'),
    'customers', jsonb_array_length(private.customers_list()));
end $$;

create function public.admin_coupon_usage() returns table (coupon_code text, orders bigint, discount_paise bigint, sales_paise bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select o.coupon_code, count(*), sum(o.discount_paise)::bigint, sum(o.total_paise)::bigint from public.orders o
    where o.coupon_code is not null and o.status not in ('expired', 'pending_payment', 'cancelled') group by 1;
end $$;

-- Saves a frozen copy of last month (or any finished month). Run by the monthly schedule and the Generate button.
create function public.generate_monthly_report(p_month date) returns date
language plpgsql security definer set search_path = '' as $$
declare m date := date_trunc('month', coalesce(p_month, private.ist_date(now()) - interval '1 month'))::date; e date;
begin
  perform private.require_admin();
  e := (m + interval '1 month - 1 day')::date;
  if e >= private.ist_date(now()) then raise exception 'That month hasn''t finished yet'; end if;
  insert into public.monthly_reports (month, data) values (m, public.admin_report(m, e,
    array['summary', 'days', 'products', 'gst', 'documents', 'orders', 'expenses', 'inventory', 'customers']))
  on conflict (month) do update set data = excluded.data, generated_at = now();
  return m;
end $$;

-- For things an admin does outside the database, such as starting a backup or downloading one.
create function public.admin_log(p_action text, p_entity text, p_id text, p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_action not in ('backup', 'restore', 'download') or p_entity <> 'backups' then raise exception 'Unknown activity'; end if;
  insert into public.audit_log (actor_id, actor_email, action, entity, entity_id, changes)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), p_action, p_entity, left(p_id, 200), p_changes);
end $$;
