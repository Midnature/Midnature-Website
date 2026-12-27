-- MIDNATURE: parcels booked with Shiprocket, and orders paid with test keys.
-- Only adds. No order, stock, price or permission that exists is changed.

-- Paid with Razorpay's test keys: no money moved, so it must never be sent out as a real order.
alter table public.orders add column is_test boolean not null default false;

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  reference text not null unique,          -- the order number we give Shiprocket. Sending it twice makes one order there
  state text not null default 'starting' check (state in ('starting', 'created', 'booked', 'failed', 'cancelled')),
  weight_kg numeric(7, 3) not null check (weight_kg > 0 and weight_kg <= 100),
  length_cm numeric(6, 1) not null check (length_cm between 0.5 and 300),
  breadth_cm numeric(6, 1) not null check (breadth_cm between 0.5 and 300),
  height_cm numeric(6, 1) not null check (height_cm between 0.5 and 300),
  sr_order_id bigint, sr_shipment_id bigint,
  awb text unique, courier text,
  status_id integer, status text, status_at timestamptz,
  pickup_note text, expected_on date, problem text,
  created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index shipments_one_live on public.shipments (order_id) where state <> 'cancelled';
create index shipments_order_idx on public.shipments (order_id);
create trigger audit after insert or update or delete on public.shipments for each row execute function private.write_audit();
alter table public.shipments enable row level security;
revoke all on public.shipments from anon, authenticated;
grant all on public.shipments to service_role;
grant select on public.shipments to authenticated;
create policy "Admins see shipments" on public.shipments for select to authenticated using ((select public.is_admin()));

-- An admin pressed Ship. Claims the order, so a second press or a second admin can't book it twice.
create function public.admin_begin_shipment(p_order uuid, p_weight numeric, p_length numeric, p_breadth numeric, p_height numeric) returns public.shipments
language plpgsql security definer set search_path = '' as $$
declare o public.orders; s public.shipments; n integer;
begin
  perform private.require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.is_test then raise exception 'This order was paid in test mode, so it can''t be shipped'; end if;
  if o.status not in ('confirmed', 'processing', 'packed') then raise exception 'Only confirmed, unshipped orders can be booked'; end if;
  if o.payment_method = 'razorpay' and o.payment_status <> 'paid' then raise exception 'This order isn''t fully paid'; end if;
  if o.payment_status in ('refunded', 'partially_refunded') then raise exception 'This order has a refund. Arrange its delivery by hand.'; end if;
  select * into s from public.shipments where order_id = o.id and state <> 'cancelled' for update;
  if found then
    if s.state = 'booked' then raise exception 'This order already has a courier booking'; end if;
    if s.state = 'starting' and s.updated_at > now() - interval '2 minutes' then raise exception 'This order is being booked right now. Wait a moment and reload.'; end if;
    -- once Shiprocket has the parcel its size is fixed there, so a retry keeps it
    update public.shipments set state = 'starting', problem = null, updated_at = now(),
      weight_kg = case when s.sr_order_id is null then coalesce(p_weight, weight_kg) else weight_kg end, length_cm = case when s.sr_order_id is null then coalesce(p_length, length_cm) else length_cm end,
      breadth_cm = case when s.sr_order_id is null then coalesce(p_breadth, breadth_cm) else breadth_cm end, height_cm = case when s.sr_order_id is null then coalesce(p_height, height_cm) else height_cm end
    where id = s.id returning * into s;
    return s;
  end if;
  if o.courier is not null or o.tracking_number is not null then raise exception 'This order already has a courier and tracking number'; end if;
  select count(*) into n from public.shipments where order_id = o.id;
  insert into public.shipments (order_id, reference, weight_kg, length_cm, breadth_cm, height_cm, created_by)
  values (o.id, o.order_number || case when n > 0 then '-' || (n + 1) else '' end, p_weight, p_length, p_breadth, p_height, auth.uid()) returning * into s;
  return s;
end $$;

-- The courier has the parcel booked: the customer can now see who carries it.
create function public.shipment_booked(p_shipment uuid, p_awb text, p_courier text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.shipments;
begin
  update public.shipments set state = 'booked', awb = p_awb, courier = p_courier, problem = null, updated_at = now() where id = p_shipment and state <> 'cancelled' returning * into s;
  if not found then raise exception 'Shipment not found'; end if;
  update public.orders set courier = p_courier, tracking_number = p_awb, tracking_url = p_url where id = s.order_id;
end $$;

create function public.shipment_cancelled(p_shipment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.shipments;
begin
  update public.shipments set state = 'cancelled', updated_at = now() where id = p_shipment and state <> 'cancelled' returning * into s;
  if not found then return; end if;
  update public.orders set courier = null, tracking_number = null, tracking_url = null, estimated_delivery_on = null where id = s.order_id and s.awb is not null and tracking_number = s.awb;
end $$;

-- News from the courier. Moves the order forward only, never back, and ignores old or repeated news.
-- Returns the order and its new status when that changed, otherwise nothing.
create function public.shipment_news(p_awb text, p_status_id integer, p_status text, p_at timestamptz, p_expected date) returns table (order_id uuid, status text)
language plpgsql security definer set search_path = '' as $$
declare s public.shipments; o public.orders; want public.order_status;
begin
  select * into s from public.shipments x where x.awb = p_awb for update;
  if not found or s.state = 'cancelled' or p_at < s.status_at then return; end if;
  update public.shipments x set status_id = p_status_id, status = left(p_status, 80), status_at = p_at, expected_on = coalesce(p_expected, x.expected_on), updated_at = now() where x.id = s.id;
  if p_status_id in (8, 45) then perform public.shipment_cancelled(s.id); return; end if;
  want := case when p_status_id = 7 then 'delivered' when p_status_id = 17 then 'out_for_delivery' when p_status_id in (6, 18, 22, 38, 39, 42, 51) then 'shipped' end;
  select * into o from public.orders x where x.id = s.order_id for update;
  update public.orders x set estimated_delivery_on = coalesce(p_expected, x.estimated_delivery_on) where x.id = o.id;
  if want is null or not ((want = 'shipped' and o.status in ('confirmed', 'processing', 'packed')) or (want = 'out_for_delivery' and o.status in ('confirmed', 'processing', 'packed', 'shipped'))
    or (want = 'delivered' and o.status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'))) then return; end if;
  update public.orders x set status = want, shipped_at = coalesce(x.shipped_at, now()), delivered_at = case when want = 'delivered' then coalesce(p_at, now()) else x.delivered_at end where x.id = o.id;
  perform private.log_event(o.id, want, null);
  return query select o.id, want::text;
end $$;

revoke execute on function public.admin_begin_shipment(uuid, numeric, numeric, numeric, numeric), public.shipment_booked(uuid, text, text, text), public.shipment_cancelled(uuid), public.shipment_news(text, integer, text, timestamptz, date) from public, anon, authenticated;
grant execute on function public.admin_begin_shipment(uuid, numeric, numeric, numeric, numeric) to authenticated;
grant execute on function public.shipment_booked(uuid, text, text, text), public.shipment_cancelled(uuid), public.shipment_news(text, integer, text, timestamptz, date) to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
