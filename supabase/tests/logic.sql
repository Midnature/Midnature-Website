-- Rule and security tests. Runs in a transaction and rolls back. For a LOCAL database only:
--   psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/logic.sql
begin;
set client_min_messages = notice;
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin
  if c is not true then raise exception 'FAILED: %', m; end if; raise notice 'ok  %', m; end $$;
create function pg_temp.fails(q text, m text, want text default '') returns void language plpgsql as $$ begin
  begin execute q; exception when others then
    if sqlerrm ilike '%' || want || '%' then raise notice 'ok  % [%]', m, sqlerrm; return; end if;
    raise exception 'FAILED: % gave the wrong error: %', m, sqlerrm; end;
  raise exception 'FAILED: % was allowed', m; end $$;
create function pg_temp.act(u uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', case when u is null then '{"role":"anon"}' else json_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('role', case when u is null then 'anon' else 'authenticated' end, true); end $$;
create function pg_temp.server() returns void language plpgsql as $$ begin
  perform set_config('role', 'none', true); perform set_config('request.jwt.claims', '{"role":"service_role"}', true); end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.in', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'asha@test.in', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'ravi@test.in', 'authenticated', 'authenticated');
insert into public.admin_users values ('00000000-0000-0000-0000-00000000000a');
insert into public.categories (id, slug, name) values ('10000000-0000-0000-0000-000000000001', 't-honey', 'H'), ('10000000-0000-0000-0000-000000000002', 't-ghee', 'G');
insert into public.products (id, category_id, slug, name, status, gst_rate, hsn_code) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 't-h', 'Test honey', 'active', 5, '0409'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 't-g', 'Test ghee', 'active', 12, '0405'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 't-d', 'Hidden draft', 'draft', null, null);
insert into public.product_variants (id, product_id, label, sku, mrp_paise, selling_price_paise, discount_kind, discount_value) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '500 g', 'TH5', 60000, 55000, 'percent', 10),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '1 kg', 'TG1', 129900, 129900, 'none', 0),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', '1 kg', 'TD1', 100, 100, 'none', 0);
select pg_temp.ok((select price_paise = 49500 from public.product_variants where sku = 'TH5'), 'final price = 550 less 10%');
select pg_temp.fails($q$insert into public.product_variants (product_id, label, sku, mrp_paise, selling_price_paise) values ('20000000-0000-0000-0000-000000000001', 'x', 'X1', 100, 200)$q$, 'price above MRP', 'within_mrp');
select pg_temp.fails($q$insert into public.product_variants (product_id, label, sku, mrp_paise, selling_price_paise, discount_kind, discount_value) values ('20000000-0000-0000-0000-000000000001', 'x', 'X1', 300, 200, 'fixed', 250)$q$, 'discount below zero', 'discount_within');
update public.store_settings set shipping_fee_paise = 5000, free_shipping_over_paise = 200000, cod_enabled = true;

-- ---- the ordering lock is on by default and nothing gets round it
select pg_temp.ok(not private.ordering_open(), 'ordering starts locked');
select pg_temp.server();
select pg_temp.fails($q$select public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, null, 'a@b.in', '9876543210', '{}', 'cod', null, null, null, true)$q$, 'locked: the order function', 'preview mode');
select pg_temp.fails($q$insert into public.orders (order_number, email, phone, payment_method, shipping_address, subtotal_paise, total_paise) values ('X', 'a@b.in', '9', 'cod', '{}', 100, 100)$q$, 'locked: a row written by hand', 'preview mode');
set local role service_role;
select pg_temp.fails($q$insert into public.orders (order_number, email, phone, payment_method, shipping_address, subtotal_paise, total_paise) values ('X', 'a@b.in', '9', 'cod', '{}', 100, 100)$q$, 'locked: a row written with the secret key', 'preview mode');
select pg_temp.fails('update private.ordering set is_open = true', 'the secret key opens the lock', 'denied');
select pg_temp.fails('select private.ordering_open()', 'the secret key reads the private schema', 'denied');
select pg_temp.ok(not public.ordering_open(), 'the server can ask');
reset role;
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails('update private.ordering set is_open = true', 'an admin opens the lock', 'denied');
select pg_temp.fails('select public.ordering_open()', 'a browser asks', 'denied');
select pg_temp.server();
update private.ordering set is_open = true; -- for the rest of this rolled-back test

-- ---- security: visitors and customers
select pg_temp.act(null);
select pg_temp.ok((select count(*) = 0 from public.products where slug = 't-d'), 'visitor cannot see drafts');
select pg_temp.ok((select count(*) = 0 from public.product_variants where sku = 'TD1'), 'visitor cannot see draft prices');
select pg_temp.fails('select * from public.orders', 'visitor reads orders', 'denied');
select pg_temp.fails('select * from public.coupons', 'visitor reads coupons', 'denied');
select pg_temp.fails('select * from public.inventory', 'visitor reads stock costs', 'denied');
select pg_temp.fails('select * from public.business_settings', 'visitor reads business settings', 'denied');
select pg_temp.fails($q$select public.quote_cart('[]', null, null, null, null, null)$q$, 'visitor calls server pricing', 'denied');
select pg_temp.fails($q$select public.confirm_razorpay_payment('x', 'y', 1, 0)$q$, 'visitor confirms a payment', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 1 from public.profiles), 'customer sees only their own profile');
select pg_temp.ok((select count(*) = 0 from public.coupons), 'customer cannot list coupons');
select pg_temp.ok((select count(*) = 0 from public.audit_log), 'customer cannot read the audit log');
select pg_temp.fails($q$insert into public.admin_users values ('00000000-0000-0000-0000-00000000000b')$q$, 'customer makes themselves admin', 'denied');
select pg_temp.fails($q$update public.profiles set email = 'x' where true$q$, 'customer changes their profile email', 'denied');
select pg_temp.fails($q$select public.admin_receive_stock('30000000-0000-0000-0000-000000000001', 5, 1, '', '', false)$q$, 'customer adds stock', 'admin access');
select pg_temp.fails($q$select public.admin_report('2026-01-01', '2026-02-01', array['summary'])$q$, 'customer opens reports', 'admin access');
select pg_temp.fails($q$select public.generate_monthly_report(null)$q$, 'customer generates reports', 'admin access');
select pg_temp.fails($q$insert into public.orders (order_number) values ('x')$q$, 'customer writes an order directly', 'denied');
select pg_temp.fails($q$insert into public.reviews (user_id, product_id, display_name, rating, body) values (auth.uid(), '20000000-0000-0000-0000-000000000001', 'Asha', 5, 'Lovely lovely honey')$q$, 'review written straight to the table', 'denied');
update public.products set name = 'hacked'; 
select pg_temp.server();
select pg_temp.ok((select count(*) = 0 from public.products where name = 'hacked'), 'customer product edits do nothing');

-- ---- stock
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select public.admin_receive_stock('30000000-0000-0000-0000-000000000001', 10, 20000, 'Farm', '', true);
select public.admin_receive_stock('30000000-0000-0000-0000-000000000001', 10, 30000, 'Farm', '', false);
select public.admin_receive_stock('30000000-0000-0000-0000-000000000002', 5, 80000, 'Dairy', '', true);
select pg_temp.ok((select stock = 20 and avg_cost_paise = 25000 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000001'), 'weighted average cost');
select pg_temp.ok((select available = 20 from public.product_variants where sku = 'TH5'), 'shop availability follows stock');
select public.admin_adjust_stock('30000000-0000-0000-0000-000000000001', 'damaged', 2, 'Broken lid');
select pg_temp.fails($q$select public.admin_adjust_stock('30000000-0000-0000-0000-000000000001', 'damaged', 50, 'x')$q$, 'damage more than exists');
select pg_temp.fails($q$update public.inventory set stock = 99$q$, 'admin edits stock without history', 'denied');
select pg_temp.fails($q$update public.product_variants set available = 99$q$, 'admin edits availability directly', 'denied');
select pg_temp.fails($q$update public.business_settings set gst_enabled = true$q$, 'GST on without details', 'gst_details');

-- ---- GST off: cash on delivery order
select pg_temp.server();
create temp table t (k text primary key, j jsonb);
grant all on t to authenticated;
create function pg_temp.addr(s text, n text) returns jsonb language sql as $$ select jsonb_build_object('full_name', 'Asha Rao', 'phone', '9876543210', 'line1', '1 MG Road', 'city', 'X', 'state_code', s, 'state', n, 'pincode', '560001') $$;
-- ---- cash on delivery is for members only
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, null, null, null, '29') ->> 'cod_enabled')::boolean, 'COD not offered to a guest');
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'COD not offered to a customer without a plan');
select pg_temp.fails($q$select public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, null, 'a@b.in', '9876543210', pg_temp.addr('29','K'), 'cod', 54500, null, null)$q$, 'a guest asks for COD anyway', 'cash on delivery');
select pg_temp.fails($q$select public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', 'asha@test.in', '9876543210', pg_temp.addr('29','K'), 'cod', 54500, null, null)$q$, 'a non-member asks for COD anyway', 'cash on delivery');
insert into public.club_plans (id, variant_id, name, interval_days, is_active) values ('40000000-0000-0000-0000-0000000000aa', '30000000-0000-0000-0000-000000000001', 'Test plan', 30, true);
insert into public.club_members (user_id, plan_id, email, phone, address, next_order_on) values ('00000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000aa', 'asha@test.in', '9876543210', '{}', '2099-01-01');
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'COD not offered to a member whose email is unconfirmed');
update auth.users set email_confirmed_at = now(), confirmation_sent_at = now() where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'COD offered to an active member');
update public.club_members set status = 'paused' where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'not while the plan is paused');
update public.club_members set status = 'cancelled' where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'not after it is cancelled');
update public.club_members set status = 'active' where user_id = '00000000-0000-0000-0000-00000000000b';
update public.store_settings set cod_enabled = false;
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'and to nobody while COD is off in Settings');
update public.store_settings set cod_enabled = true;

insert into t select 'cod', public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":3}]', null, '00000000-0000-0000-0000-00000000000b', 'asha@test.in', '9876543210', pg_temp.addr('29', 'Karnataka'), 'cod', 153500, 'IGNORED', null);
select pg_temp.ok((select d.data ->> 'title' = 'Invoice' and d.tax_paise = 0 and not d.gst_applied and d.data #> '{seller,gstin}' is null and d.data #> '{buyer,gstin}' is null and d.total_paise = 153500
  from public.documents d where order_id = (select (j ->> 'id')::uuid from t where k = 'cod')), 'GST off: plain invoice, no tax, no GSTIN');
select pg_temp.ok((select stock = 15 and reserved = 0 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000001'), 'confirmed order reduces stock');
select pg_temp.fails($q$select public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, null, 'a@b.in', '9876543210', pg_temp.addr('29','K'), 'cod', 1, null, null)$q$, 'tampered total', 'prices have changed');
select pg_temp.fails($q$select public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":6}]', null, null, 'a@b.in', '9876543210', pg_temp.addr('29','K'), 'cod', 1, null, null)$q$, 'oversell', 'up to 5');

-- ---- GST on, prices include GST, same state, coupon on ghee only
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
update public.business_settings set gst_enabled = true, gstin = '29ABCDE1234F1Z5', state_code = '29', state = 'Karnataka', address_line1 = '1 Test St', default_gst_rate = 5;
insert into public.coupons (code, kind, value, max_discount_paise, applies_to, product_ids, per_customer_limit, first_order_only)
  values ('GHEE10', 'percent', 10, 10000, 'products', array['20000000-0000-0000-0000-000000000002'::uuid], 1, false),
         ('FIRSTORDER', 'fixed', 5000, null, 'all', '{}', null, true),
         ('OLD', 'fixed', 5000, null, 'all', '{}', null, false);
update public.coupons set starts_at = now() - interval '9 days', ends_at = now() - interval '1 day' where code = 'OLD';
select pg_temp.server();
insert into t select 'q', public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1},{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":1}]', 'ghee10', null, null, null, '29');
select pg_temp.ok((select (j ->> 'discount')::int = 10000 and (j ->> 'total')::int = 49500 + 119900 + 5000 from t where k = 'q'), 'coupon only discounts its product, capped');
select pg_temp.ok((select (j #>> '{lines,1,tax}')::int = 12846 and (j #>> '{lines,1,taxable}')::int = 119900 - 12846 from t where k = 'q'), 'inclusive 12% tax splits evenly');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'GHEE10', null, null, null, '29') ->> 'coupon_error' like '%doesn''t apply%'), 'coupon refused for other products');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'FIRSTORDER', '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'coupon_error' like '%first orders%'), 'first-order coupon refused for a returning customer');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'FIRSTORDER', null, 'ASHA@test.in', null, '29') ->> 'coupon_error' like '%first orders%'), 'and refused as a guest with the same email');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'OLD', null, null, null, '29') ->> 'coupon_error' like '%expired%'), 'expired coupon refused');

insert into t select 'rzp', public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":3},{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":1}]', 'GHEE10', null, 'ravi@test.in', '9123456780', pg_temp.addr('27', 'Maharashtra'), 'razorpay', 148500 + 119900, '27ABCDE1234F1Z5', 'Ravi Stores');
select pg_temp.ok((select stock = 15 and reserved = 3 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000001'), 'unpaid order only holds stock');
select pg_temp.ok((select count(*) = 0 from public.documents where order_id = (select (j ->> 'id')::uuid from t where k = 'rzp')), 'no invoice before payment');
select public.attach_razorpay_order((select (j ->> 'id')::uuid from t where k = 'rzp'), 'order_T1');
select pg_temp.fails($q$select public.confirm_razorpay_payment('order_T1', 'pay_T1', 100, 0)$q$, 'short payment', 'does not match');
select public.confirm_razorpay_payment('order_T1', 'pay_T1', 268400, 6335);
select public.confirm_razorpay_payment('order_T1', 'pay_T1', 268400, 6335);
select pg_temp.ok((select count(*) = 1 from public.payments where reference = 'pay_T1'), 'repeat webhook changes nothing');
select pg_temp.ok((select data ->> 'title' = 'Tax Invoice' and (data ->> 'interstate')::boolean and data #>> '{buyer,gstin}' = '27ABCDE1234F1Z5'
  and tax_paise = round(148500 * 5 / 105.0) + round(119900 * 12 / 112.0) and length(number) <= 16 from public.documents where kind = 'invoice' and order_id = (select (j ->> 'id')::uuid from t where k = 'rzp')), 'other state: IGST tax invoice');
select pg_temp.ok((select count(*) = 1 from public.documents where kind = 'receipt'), 'payment receipt issued');
select pg_temp.ok((select stock = 12 and reserved = 0 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000001'), 'payment turns the hold into a sale');

-- ---- old invoices stay frozen
select pg_temp.ok((select data ->> 'title' = 'Invoice' and tax_paise = 0 from public.documents where order_id = (select (j ->> 'id')::uuid from t where k = 'cod')), 'turning GST on left the old invoice alone');
select pg_temp.fails($q$update public.documents set total_paise = 1$q$, 'edit an issued invoice', 'cannot be changed');
select pg_temp.fails($q$delete from public.documents$q$, 'delete an issued invoice', 'cannot be deleted');
select pg_temp.fails($q$delete from public.audit_log$q$, 'erase the audit log', 'cannot be changed');

delete from public.club_members where plan_id = '40000000-0000-0000-0000-0000000000aa';
-- ---- Harvest Club
insert into public.products (id, category_id, slug, name, status, club_only) values ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', 't-club', 'Refill', 'active', true);
insert into public.product_variants (id, product_id, label, sku, mrp_paise, selling_price_paise) values ('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000009', '500 g', 'CLUB1', 79900, 79900);
select private.move_stock('30000000-0000-0000-0000-000000000009', 'opening', 2, 0, 0, 10000);
insert into public.club_plans (id, variant_id, name, interval_days, is_active) values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000009', 'Refill', 30, true);
insert into public.coupons (code, kind, value, members_only) values ('CLUB15', 'percent', 15, true);
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000009","quantity":1}]', null, null, null, null, null) #>> '{problems,0,message}' like '%no longer sold%'), 'club packs cannot be bought in the shop');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'CLUB15', '00000000-0000-0000-0000-00000000000c', null, null, null) ->> 'coupon_error' like '%members%'), 'member code refused before joining');
select public.join_club('00000000-0000-0000-0000-00000000000c', '40000000-0000-0000-0000-000000000001', 'club@test.in', '9333333333', pg_temp.addr('29', 'Karnataka'));
select pg_temp.fails($q$select public.join_club('00000000-0000-0000-0000-00000000000c', '40000000-0000-0000-0000-000000000001', 'club@test.in', '9333333333', pg_temp.addr('29', 'Karnataka'))$q$, 'join the same plan twice', 'already on this plan');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'CLUB15', '00000000-0000-0000-0000-00000000000c', null, null, null) ->> 'coupon_error' is null), 'member code works after joining');
select pg_temp.ok(public.run_club_orders() = 0, 'nothing due yet');
update public.club_members set next_order_on = current_date - 1 where plan_id = '40000000-0000-0000-0000-000000000001';
select pg_temp.ok(public.run_club_orders() = 1, 'due delivery becomes an order');
update public.club_members set next_order_on = current_date - 1 where plan_id = '40000000-0000-0000-0000-000000000001';
select pg_temp.ok(public.run_club_orders() = 0, 'no stock: no order');
select pg_temp.ok((select last_problem like '%out of stock%' and status = 'active' from public.club_members where plan_id = '40000000-0000-0000-0000-000000000001'), 'and the reason is kept for the admin');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 0 from public.club_members where plan_id = '40000000-0000-0000-0000-000000000001'), 'others cannot see a membership');
select pg_temp.fails($q$select public.join_club(auth.uid(), '40000000-0000-0000-0000-000000000001', 'x@x.in', '9333333333', '{}')$q$, 'joining without the server', 'denied');
select pg_temp.server();
create temp table club_ids as select id from public.club_members; grant select on club_ids to authenticated;
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.set_club_membership((select id from club_ids), 'cancel')$q$, 'cancel someone else''s membership', 'not found');
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select public.set_club_membership((select id from club_ids), 'cancel');
select pg_temp.ok((select status = 'cancelled' from public.club_members), 'member can cancel');
select pg_temp.server();
delete from public.club_members;
do $x$ declare o record; begin for o in select id from public.orders where email = 'club@test.in' loop perform public.admin_cancel_order(o.id, 'test tidy', true); end loop; end $x$;
update public.orders set user_id = null where email = 'club@test.in';

-- ---- who sees which order
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 1 from public.orders) and (select count(*) = 1 from public.documents), 'Asha sees her order and invoice only');
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok((select count(*) = 0 from public.orders) and (select count(*) = 0 from public.order_items) and (select count(*) = 0 from public.documents), 'Ravi sees none of it');

-- ---- refunds
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails($q$select public.admin_set_order_status((select (j ->> 'id')::uuid from t where k = 'rzp'), 'delivered', '', '', '', '')$q$, 'skip shipping', 'can''t go from');
select public.admin_set_order_status((select (j ->> 'id')::uuid from t where k = 'rzp'), 'shipped', 'Courier', 'AWB1', '', '');
select public.admin_set_order_status((select (j ->> 'id')::uuid from t where k = 'rzp'), 'delivered', '', '', '', '');
insert into t select 'r1', public.admin_begin_refund((select (j ->> 'id')::uuid from t where k = 'rzp'),
  (select jsonb_build_array(jsonb_build_object('item_id', id, 'quantity', 1, 'condition', 'restock')) from public.order_items where sku = 'TH5' and order_id = (select (j ->> 'id')::uuid from t where k = 'rzp')), false, null, 'bank_transfer', 'Changed mind');
select public.finish_refund((select (j ->> 'id')::uuid from t where k = 'r1'), 'UTR1');
select pg_temp.ok((select d.total_paise = 49500 and d.tax_paise = round(49500 * 5 / 105.0) and d.against_id is not null from public.documents d where kind = 'credit_note'), 'partial return: credit note with its tax');
select pg_temp.ok((select stock = 13 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000001'), 'returned jar is back in stock');
insert into t select 'r2', public.admin_begin_refund((select (j ->> 'id')::uuid from t where k = 'rzp'), null, false, 218900, 'razorpay', 'Rest');
select pg_temp.fails($q$select public.finish_refund((select (j ->> 'id')::uuid from t where k = 'r2'), 'fake')$q$, 'admin fakes a Razorpay refund', 'completed by Razorpay');
select pg_temp.fails($q$select public.admin_begin_refund((select (j ->> 'id')::uuid from t where k = 'rzp'), null, false, 1, 'cash', 'x')$q$, 'refund more than was paid', 'no payment');
select pg_temp.server();
select public.fail_refund((select (j ->> 'id')::uuid from t where k = 'r2'), 'bank said no');
select pg_temp.ok((select refunded_paise = 49500 and payment_status = 'partially_refunded' from public.orders where razorpay_order_id = 'order_T1'), 'failed refund is undone');
insert into t select 'r3', public.admin_begin_refund((select (j ->> 'id')::uuid from t where k = 'rzp'), null, false, 218900, 'razorpay', 'Rest');
select public.finish_refund((select (j ->> 'id')::uuid from t where k = 'r3'), 'rfnd_1');
select pg_temp.ok((select sum(case kind when 'invoice' then tax_paise when 'credit_note' then -tax_paise end) = 0 and sum(case kind when 'invoice' then total_paise when 'credit_note' then -total_paise end) = 0
  from public.documents where order_id = (select (j ->> 'id')::uuid from t where k = 'rzp')), 'fully refunded order nets to exactly zero, tax included');

-- ---- unpaid orders and late payments
insert into t select 'exp', public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":4}]', null, null, 'late@test.in', '9000000001', pg_temp.addr('29', 'Karnataka'), 'razorpay', 519600, null, null);
select public.attach_razorpay_order((select (j ->> 'id')::uuid from t where k = 'exp'), 'order_T2');
update public.orders set expires_at = now() - interval '1 minute' where razorpay_order_id = 'order_T2';
select pg_temp.ok(public.expire_unpaid_orders() = 1, 'one unpaid order expires');
select pg_temp.ok((select reserved = 0 and stock = 4 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000002'), 'unpaid hold is released');
insert into public.club_members (user_id, plan_id, email, phone, address, next_order_on) values ('00000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000aa', 'asha@test.in', '9876543210', '{}', '2099-01-01');
insert into t select 'cod2', public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', 'quick@test.in', '9000000002', pg_temp.addr('29', 'Karnataka'), 'cod', 134900, null, null);
select pg_temp.ok(public.confirm_razorpay_payment('order_T2', 'pay_T2', 519600, 0) = 'on_hold', 'late payment with no stock is held, not lost');

-- ---- cancel an unpaid order this month: invoice cancelled, stock back
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select public.admin_cancel_order((select (j ->> 'id')::uuid from t where k = 'cod2'), 'Customer asked', true);
select pg_temp.ok((select status = 'cancelled' from public.documents where kind = 'invoice' and order_id = (select (j ->> 'id')::uuid from t where k = 'cod2')), 'invoice cancelled');
select pg_temp.ok((select stock = 4 from public.inventory where variant_id = '30000000-0000-0000-0000-000000000002'), 'cancelled stock returned');
select public.admin_set_order_status((select (j ->> 'id')::uuid from t where k = 'exp'), 'confirmed', '', '', '', '');
select pg_temp.ok((select status = 'confirmed' from public.orders where razorpay_order_id = 'order_T2'), 'held order released once stock is there');

-- ---- support chat
select pg_temp.server();
insert into public.chat_sessions (id, token_hash) values ('50000000-0000-0000-0000-000000000001', 'tok');
insert into public.chat_codes (session_id, order_id, code_hash) values ('50000000-0000-0000-0000-000000000001', (select (j ->> 'id')::uuid from t where k = 'cod'), 'right');
select pg_temp.ok((select bool_and(public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'wrong') is null) from generate_series(1, 5)), 'wrong codes refused');
select pg_temp.ok(public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'right') is null, 'the right code is refused after five wrong tries');
insert into public.chat_codes (session_id, order_id, code_hash, expires_at) values ('50000000-0000-0000-0000-000000000001', (select (j ->> 'id')::uuid from t where k = 'cod'), 'late', now() - interval '1 second');
update public.chat_codes set created_at = now() - interval '1 hour' where code_hash = 'right';
select pg_temp.ok(public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'late') is null, 'an expired code is refused');
insert into public.chat_codes (session_id, order_id, code_hash, created_at) values ('50000000-0000-0000-0000-000000000001', (select (j ->> 'id')::uuid from t where k = 'cod'), 'good', now() + interval '1 second');
select pg_temp.ok(public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'good') is not null, 'the right code works');
select pg_temp.ok(public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'good') is null, 'and only once');
select pg_temp.act(null);
select pg_temp.fails('select * from public.chat_messages', 'visitor reads chats', 'denied');
select pg_temp.fails($q$select public.verify_chat_code('50000000-0000-0000-0000-000000000001', 'x')$q$, 'visitor tries codes directly', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 0 from public.chat_sessions) and (select count(*) = 0 from public.support_tickets), 'customers cannot read chat records');
select pg_temp.fails('select * from public.chat_codes', 'customer reads one-time codes', 'denied');
select pg_temp.fails($q$select public.admin_chat_reply('50000000-0000-0000-0000-000000000001', 'hi')$q$, 'customer replies as staff', 'admin access');
select pg_temp.fails($q$select public.admin_log('backup', 'backups', null, '{}')$q$, 'customer writes in the activity log', 'admin access');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails('select * from public.chat_codes', 'even admins cannot read one-time codes', 'denied');
select public.admin_chat_reply('50000000-0000-0000-0000-000000000001', 'Hello, this is Priya');
select pg_temp.ok((select status = 'human' and assigned_to is not null from public.chat_sessions), 'an admin reply takes the chat over');

-- ---- profit
select public.admin_record_payment((select (j ->> 'id')::uuid from t where k = 'cod'), 'cash', '');
insert into public.expenses (category_id, spent_on, description, amount_paise) select id, private_today, 'Boxes', 30000 from public.expense_categories, (select (now() at time zone 'Asia/Kolkata')::date private_today) x where name = 'Packaging';
insert into t select 'rep', public.admin_report((now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date, array['summary','days','products','gst','documents','orders','expenses','inventory','customers']);
select pg_temp.server();
select jsonb_pretty(j -> 'summary') from t where k = 'rep';
-- honey: 3 cod + 3 sold - 1 returned at 250 (= 5 x 250), ghee: 1 (refunded by amount, goods not returned) + 4 at 800
select pg_temp.ok((select (j #>> '{summary,cogs}')::int = 5 * 25000 + 5 * 80000 from t where k = 'rep'), 'cost of goods: sold less restocked');
select pg_temp.ok((select (j #>> '{summary,net_sales}')::int = 153500 + (519600 - 2 * round(519600 * 12 / 224.0)) from t where k = 'rep'), 'net sales exclude GST, refunds and cancelled invoices');
select pg_temp.ok((select (j #>> '{summary,stock_losses}')::int = 50000 from t where k = 'rep'), 'damaged jars count as a loss');
select pg_temp.ok((select (j #>> '{summary,net_profit}')::int = (j #>> '{summary,net_sales}')::int - 525000 - 50000 - 6335 - 30000 from t where k = 'rep'), 'net profit takes off everything');
select pg_temp.ok((select (select sum((x ->> 'net_sales')::int) from jsonb_array_elements(j -> 'days') x) = (j #>> '{summary,net_sales}')::int from t where k = 'rep'), 'daily sheet adds up to the summary');
select pg_temp.ok((select (select sum((x ->> 'taxable')::int) from jsonb_array_elements(j #> '{gst,by_rate}') x) + (j #>> '{gst,non_gst_sales}')::int = (j #>> '{summary,net_sales}')::int from t where k = 'rep'), 'GST sheet reconciles to the summary');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select public.admin_months(12) is not null as months, public.admin_attention() as attention;
select * from public.admin_coupon_usage();
select pg_temp.ok(public.generate_monthly_report(null) is not null, 'monthly report saved');
select pg_temp.ok(public.admin_archive_or_delete_product('20000000-0000-0000-0000-000000000001') = 'archived', 'sold product is archived, not deleted');
select pg_temp.ok(public.admin_archive_or_delete_product('20000000-0000-0000-0000-000000000003') = 'deleted', 'unused product is deleted');
select pg_temp.ok((select count(*) > 0 from public.audit_log where actor_email = 'admin@test.in' and entity = 'business_settings'), 'GST change is in the audit log');
select pg_temp.server();
select pg_temp.ok((select max(split_part(number, '/', 3)::int) = count(*) from public.documents where kind = 'invoice'), 'invoice numbers have no gaps');
-- ---- a guest order joins the account of whoever proves the email is theirs
select pg_temp.server();
update public.orders set user_id = null, email = 'ravi@test.in' where razorpay_order_id = 'order_T1';
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok(public.claim_guest_orders() = 0, 'an unproven email claims nothing');
select pg_temp.server();
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000c'; -- made without a confirmation email
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok(public.claim_guest_orders() = 0, 'nor does an account nobody sent a link to');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok(public.claim_guest_orders() = 0, 'nor someone with a different email');
select pg_temp.server();
update auth.users set confirmation_sent_at = now() where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok(public.claim_guest_orders() = 1, 'the proven owner gets it');
select pg_temp.ok((select count(*) = 1 from public.orders where razorpay_order_id = 'order_T1'), 'and can now see it');
select pg_temp.act(null);
select pg_temp.fails('select public.claim_guest_orders()', 'a visitor claims orders', 'denied');
select pg_temp.server();

-- ---- offline bills
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000001","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}]}')$q$, 'a customer makes an offline bill', 'admin access');
select pg_temp.ok((select count(*) = 0 from public.offline_bills), 'a customer sees no offline bills');
select pg_temp.fails($q$insert into public.offline_bills (id) values (gen_random_uuid())$q$, 'nobody writes one by hand', 'denied');
select pg_temp.act(null);
select pg_temp.fails('select * from public.offline_bills', 'a visitor reads offline bills', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000001","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}]}');
select pg_temp.ok((select total_paise = 84800 and tax_paise = 0 and not gst_applied and data ->> 'title' = 'Bill' and number like 'MNS/%/00001' and data #> '{seller,gstin}' is null from public.offline_bills where id = '50000000-0000-0000-0000-000000000001'), 'no GST: 2 x 399 + 50 = 848, own number series, no GSTIN');
select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000001","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}]}');
select pg_temp.ok((select count(*) = 1 from public.offline_bills), 'pressing the button twice makes one bill');
select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000002","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}],"gst":true,"gst_included":true,"discount_kind":"percent","discount_value":10,"total":1}');
select pg_temp.ok((select total_paise = 76320 and tax_paise = 3420 + 686 and data ->> 'title' = 'Tax Invoice' and taxable_paise + tax_paise = total_paise from public.offline_bills where id = '50000000-0000-0000-0000-000000000002'), 'GST inside prices, 10% off spread over items, a made-up total ignored');
select public.admin_create_offline_bill(replace('{"id":"50000000-0000-0000-0000-000000000003","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}],"gst":true,"gst_included":false,"discount_kind":"fixed","discount_value":4800}', '"state_code":"29"', '"state_code":"27"')::jsonb);
select pg_temp.ok((select (data ->> 'interstate')::boolean and total_paise = 80000 + tax_paise and (select sum((l ->> 'discount')::int) = 4800 from jsonb_array_elements(data -> 'lines') l) from public.offline_bills where id = '50000000-0000-0000-0000-000000000003'), 'GST added on top, other state is IGST, fixed discount adds up exactly');
select pg_temp.fails($q$select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000004","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}],"discount_kind":"fixed","discount_value":84800}')$q$, 'a discount of everything', 'something to pay');
select pg_temp.fails($q$select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000004","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"X","quantity":-2,"unit":100}]}')$q$, 'a negative quantity', 'quantity');
select pg_temp.fails($q$select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000004","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[]}')$q$, 'an empty bill', 'at least one item');
select public.admin_create_offline_bill('{"id":"50000000-0000-0000-0000-000000000005","customer":{"name":"Walk In","phone":"9812345678","state_code":"29","state":"Karnataka"},"payment_method":"cash","lines":[{"name":"Acacia honey","label":"250 g","quantity":2,"unit":39900,"rate":5},{"name":"Gift wrap","quantity":1,"unit":5000,"rate":18}],"replaces":"50000000-0000-0000-0000-000000000001"}');
select pg_temp.ok((select status = 'cancelled' and cancel_reason like 'Corrected by MNS/%' from public.offline_bills where id = '50000000-0000-0000-0000-000000000001'), 'a correction cancels the old bill and says so');
select public.admin_update_offline_bill('50000000-0000-0000-0000-000000000002', 'unpaid', null, null);
select public.admin_update_offline_bill('50000000-0000-0000-0000-000000000002', 'paid', 'upi', 'UTR1');
select pg_temp.ok((select payment_status = 'paid' and payment_method = 'upi' from public.offline_bills where id = '50000000-0000-0000-0000-000000000002'), 'payment can be recorded');
select pg_temp.fails($q$select public.admin_update_offline_bill('50000000-0000-0000-0000-000000000001', 'paid', 'upi', '')$q$, 'a cancelled bill cannot be paid', 'already cancelled');
select pg_temp.server();
select pg_temp.fails($q$update public.offline_bills set total_paise = 1 where id = '50000000-0000-0000-0000-000000000002'$q$, 'an issued bill is edited', 'cannot be changed');
select pg_temp.fails($q$delete from public.offline_bills$q$, 'an issued bill is deleted', 'cannot be deleted');
select pg_temp.ok((select count(*) = 0 from public.documents where number like 'MNS/%') and (select count(*) = 0 from public.orders where order_number like 'MNS%'), 'offline bills stay out of online orders and invoices');

-- ---- a membership that has ended
update public.club_members set status = 'active', ends_on = private.ist_date(now()) where user_id = '00000000-0000-0000-0000-00000000000b' and plan_id = '40000000-0000-0000-0000-0000000000aa';
select pg_temp.ok(private.cod_member('00000000-0000-0000-0000-00000000000b'), 'COD on the last day of a membership');
update public.club_members set ends_on = private.ist_date(now()) - 1 where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok(not private.cod_member('00000000-0000-0000-0000-00000000000b'), 'not the day after');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'CLUB15', '00000000-0000-0000-0000-00000000000b', null, null, null) ->> 'coupon_error' like '%members%'), 'nor the member coupon');
update public.club_members set next_order_on = current_date - 1 where user_id = '00000000-0000-0000-0000-00000000000b';
select public.run_club_orders();
select pg_temp.ok((select next_order_on = current_date - 1 and last_problem is null from public.club_members where user_id = '00000000-0000-0000-0000-00000000000b'), 'and no more deliveries are ordered');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.admin_set_member_end((select id from public.club_members limit 1), '2099-01-01')$q$, 'a member extends their own plan', 'admin access');
select pg_temp.fails($q$update public.club_members set ends_on = null$q$, 'or edits it directly', 'denied');

-- ---- Notify Me
select pg_temp.server();
update public.products set archived_at = null, status = 'active' where id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
select pg_temp.ok(public.save_product_alert('20000000-0000-0000-0000-000000000001', 'Ask@Test.in', '9812345678') = 'new', 'alert saved with a phone number');
select pg_temp.ok(public.save_product_alert('20000000-0000-0000-0000-000000000001', 'ask@test.in', '') = 'already', 'asking twice makes one entry');
select pg_temp.ok((select count(*) = 1 and max(phone) = '9812345678' from public.product_alerts where email = 'ask@test.in'), 'and keeps the phone number');
select pg_temp.fails($q$select public.save_product_alert('20000000-0000-0000-0000-000000000003', 'ask@test.in', '')$q$, 'an alert for a hidden product', 'shop any more');
select pg_temp.fails($q$insert into public.product_alerts (product_id, email, phone) values ('20000000-0000-0000-0000-000000000002', 'x@y.in', '12345')$q$, 'a phone number that is not one', 'check constraint');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*) = 0 from public.product_alerts) and (select count(*) = 0 from public.email_log), 'customers cannot read subscribers or the email log');

-- ---- reviews
select pg_temp.server();
create temp table rv as select o.id, i.product_id from public.orders o join public.order_items i on i.order_id = o.id where i.quantity > i.refunded_quantity and i.product_id is not null and o.razorpay_order_id = 'order_T1' limit 1;
update public.orders set status = 'shipped' where id = (select id from rv);
grant all on rv to authenticated;
select pg_temp.fails($q$select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', '', 5, 'Lovely lovely honey', '')$q$, 'a review before delivery', 'once it has been delivered');
update public.orders set status = 'delivered' where id = (select id from rv);
select pg_temp.fails($q$select public.submit_review((select id from rv), '20000000-0000-0000-0000-000000000003', 'Ravi', '', 5, 'Lovely lovely honey', '')$q$, 'a review of something not bought', 'part of this order');
select pg_temp.fails($q$select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', '', 6, 'Lovely lovely honey', '')$q$, 'six stars', 'check constraint');
select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', 'Pune', 5, 'Lovely lovely honey', '');
select pg_temp.fails($q$select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', '', 5, 'Lovely lovely honey', '')$q$, 'the same review again', 'already reviewed');
select pg_temp.act(null);
select pg_temp.ok((select count(*) = 0 from public.reviews where display_name = 'Ravi'), 'hidden until approved');
select pg_temp.fails('select user_id from public.reviews', 'visitors see who wrote it', 'denied');
select pg_temp.fails($q$select public.submit_review(null, null, '', '', 1, '', '')$q$, 'a visitor calls it directly', 'denied');

select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails('select public.admin_reviews()', 'a customer opens the review desk', 'admin access');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) >= 1 from jsonb_array_elements(public.admin_reviews()) r where r ->> 'display_name' = 'Ravi' and r #>> '{order,order_number}' is not null), 'the admin sees which order a review came from');
update public.reviews set status = 'spam' where display_name = 'Ravi';
select pg_temp.act(null);
select pg_temp.ok((select count(*) = 0 from public.reviews where display_name = 'Ravi'), 'spam stays hidden');

-- ---- UGC videos
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$insert into public.ugc_videos (title, video_url, duration_seconds) values ('Mine', 'x', 5)$q$, 'a customer adds a video', 'row-level');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails($q$insert into public.ugc_videos (title, video_url, duration_seconds) values ('Long', 'x', 61)$q$, 'a video over 60 seconds', 'check constraint');
insert into public.ugc_videos (title, video_url, duration_seconds, is_active) select 'V' || g || ' film', 'x', 20, g > 1 from generate_series(1, 10) g;
select pg_temp.fails($q$insert into public.ugc_videos (title, video_url, duration_seconds) values ('Eleventh', 'x', 5)$q$, 'an eleventh video', 'up to 10');
select pg_temp.act(null);
select pg_temp.ok((select count(*) = 9 from public.ugc_videos), 'visitors see only the ones switched on');

-- ---- welcome offer
select pg_temp.ok(public.welcome_offer() is null, 'no offer until it is set up');
select pg_temp.server();
insert into public.coupons (code, kind, value, first_order_only) values ('WELCOMEX', 'percent', 10, true);
update public.store_settings set welcome_enabled = true, welcome_code = 'WELCOMEX';
select pg_temp.act(null);
select pg_temp.ok(public.welcome_offer() ->> 'percent' = '10', 'shown once a real first-order coupon stands behind it');
select pg_temp.server();
update public.coupons set is_active = false where code = 'WELCOMEX';
select pg_temp.act(null);
select pg_temp.ok(public.welcome_offer() is null, 'gone the moment the coupon is off');
select pg_temp.server();

-- ---- the collection
insert into public.product_variants (product_id, label, sku, weight_grams, is_active, sort_order) values ('20000000-0000-0000-0000-000000000001', '150 g', 'T-NOPRICE', 150, false, 9);
select pg_temp.ok((select coming_sizes = array['150 g'] from public.products where id = '20000000-0000-0000-0000-000000000001'), 'a size without a price is announced as coming');
select pg_temp.fails($q$update public.product_variants set is_active = true where sku = 'T-NOPRICE'$q$, 'a size without a price is put on sale', 'on_sale_needs_price');
select pg_temp.fails($q$update public.product_variants set selling_price_paise = 100 where sku = 'T-NOPRICE'$q$, 'half a price', 'both_prices_or_none');
select pg_temp.ok((select public.quote_cart(jsonb_build_array(jsonb_build_object('variant_id', id, 'quantity', 1)), null, null, null, null, null) -> 'problems' <> '[]' from public.product_variants where sku = 'T-NOPRICE'), 'it cannot be bought from a made-up cart');
select pg_temp.act(null);
select pg_temp.ok((select count(*) = 0 from public.product_variants where sku = 'T-NOPRICE'), 'visitors cannot read it');
select pg_temp.fails($q$insert into public.product_contents (product_id, item_id, size_label) values ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '1')$q$, 'a visitor changes what a pack holds', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$insert into public.product_contents (product_id, item_id, size_label) values ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '1')$q$, 'a customer does', 'row-level');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
update public.product_variants set mrp_paise = 20000, selling_price_paise = 19900, is_active = true where sku = 'T-NOPRICE';
select pg_temp.ok((select coming_sizes = '{}' from public.products where id = '20000000-0000-0000-0000-000000000001'), 'once priced and on sale it is no longer coming');
insert into public.product_contents (product_id, item_id, size_label) values ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '250 g');
select pg_temp.server();

-- ---- stock changed while editing a product
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
create temp table edit_me on commit drop as select p.id pid, v.id vid, i.stock was, jsonb_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'category_id', p.category_id, 'status', 'draft', 'is_featured', false, 'images', '[]'::jsonb,
  'variants', (select jsonb_agg(jsonb_build_object('id', x.id, 'label', x.label, 'sku', x.sku, 'mrp_paise', x.mrp_paise, 'selling_price_paise', x.selling_price_paise, 'discount_kind', x.discount_kind, 'discount_value', x.discount_value, 'is_active', x.is_active, 'stock_change', case when x.id = v.id then 7 end)) from public.product_variants x where x.product_id = p.id)) body
from public.products p join public.product_variants v on v.product_id = p.id join public.inventory i on i.variant_id = v.id where p.id = '20000000-0000-0000-0000-000000000001' order by v.sort_order limit 1;
select public.admin_save_product(body) from edit_me;
select pg_temp.ok((select i.stock = e.was + 7 from edit_me e join public.inventory i on i.variant_id = e.vid), 'the difference is added to the stock');
select pg_temp.ok((select m.reason = 'correction' and m.stock_change = 7 from edit_me e join public.stock_movements m on m.variant_id = e.vid order by m.id desc limit 1), 'and it is in the stock history');
select pg_temp.server();

-- ---- parcels
select pg_temp.server();
insert into public.orders (order_number, email, phone, status, payment_method, payment_status, shipping_address, subtotal_paise, total_paise)
values ('MN-SHIP-1', 'ship@test.in', '9812345678', 'confirmed', 'razorpay', 'paid', '{"full_name":"S H"}', 100, 100), ('MN-SHIP-2', 'ship@test.in', '9812345678', 'confirmed', 'razorpay', 'unpaid', '{"full_name":"S H"}', 100, 100), ('MN-SHIP-3', 'ship@test.in', '9812345678', 'confirmed', 'razorpay', 'paid', '{"full_name":"S H"}', 100, 100);
update public.orders set is_test = true where order_number = 'MN-SHIP-3';
create function pg_temp.oid(n text) returns uuid language sql security definer as $$ select id from public.orders where order_number = n $$;
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.admin_begin_shipment(pg_temp.oid('MN-SHIP-1'), 1, 10, 10, 10)$q$, 'a customer books a courier', 'Admin');
select pg_temp.ok((select count(*) = 0 from public.shipments), 'customers cannot read parcels');
select pg_temp.fails($q$select public.shipment_news('X', 7, 'DELIVERED', now(), null)$q$, 'a customer reports a delivery', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails($q$select public.admin_begin_shipment(pg_temp.oid('MN-SHIP-2'), 1, 10, 10, 10)$q$, 'an unpaid order is shipped', 'paid');
select pg_temp.fails($q$select public.admin_begin_shipment(pg_temp.oid('MN-SHIP-3'), 1, 10, 10, 10)$q$, 'a test order is shipped', 'test mode');
select pg_temp.ok((select reference = 'MN-SHIP-1' from public.admin_begin_shipment(pg_temp.oid('MN-SHIP-1'), 1, 10, 10, 10)), 'an admin books it');
select pg_temp.fails($q$select public.admin_begin_shipment(pg_temp.oid('MN-SHIP-1'), 1, 10, 10, 10)$q$, 'a second press', 'right now');
select pg_temp.fails($q$insert into public.shipments (order_id, reference, weight_kg, length_cm, breadth_cm, height_cm) values (pg_temp.oid('MN-SHIP-1'), 'X', 1, 1, 1, 1)$q$, 'an admin writes a parcel directly', 'denied');
select pg_temp.server();
select public.shipment_booked(id, 'AWB1', 'Delhivery', 'https://x.in/AWB1') from public.shipments where reference = 'MN-SHIP-1';
select pg_temp.ok((select tracking_number = 'AWB1' and status = 'confirmed' from public.orders where order_number = 'MN-SHIP-1'), 'booking shows the courier but does not mark it shipped');
select pg_temp.ok((select status = 'shipped' from public.shipment_news('AWB1', 42, 'PICKED UP', now() - interval '3 hours', null)), 'picked up means shipped');
select pg_temp.ok((select count(*) = 0 from public.shipment_news('AWB1', 42, 'PICKED UP', now() - interval '3 hours', null)), 'repeated news changes nothing');
select pg_temp.ok((select status = 'delivered' from public.shipment_news('AWB1', 7, 'DELIVERED', now() - interval '1 hour', null)), 'delivered');
select pg_temp.ok((select count(*) = 0 from public.shipment_news('AWB1', 17, 'OUT FOR DELIVERY', now() - interval '2 hours', null)), 'late news does not move it back');
select pg_temp.ok((select status = 'delivered' from public.orders where order_number = 'MN-SHIP-1'), 'and it stays delivered');

rollback;
