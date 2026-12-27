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
insert into public.memberships (id, user_id, member_no, full_name, email) values ('50000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'MNHC-TEST-0001', 'Asha Rao', 'asha@test.in');
insert into public.membership_terms (id, membership_id, kind, starts_on, ends_on, reason, given_by) values ('51000000-0000-0000-0000-00000000000b', '50000000-0000-0000-0000-00000000000b', 'complimentary', private.ist_date(now()), private.ist_date(now()) + 364, 'for the test', '00000000-0000-0000-0000-00000000000a');
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'COD not offered to a member whose email is unconfirmed');
update auth.users set email_confirmed_at = now(), confirmation_sent_at = now() where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'COD offered to an active member');
update public.membership_terms set starts_on = private.ist_date(now()) - 365, ends_on = private.ist_date(now()) - 1;
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'not the day after it ends');
update public.membership_terms set starts_on = private.ist_date(now()), ends_on = private.ist_date(now()) + 364; update public.memberships set cancelled_at = now();
select pg_temp.ok(not (public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', null, '00000000-0000-0000-0000-00000000000b', null, null, '29') ->> 'cod_enabled')::boolean, 'not after it is cancelled');
update public.memberships set cancelled_at = null;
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

delete from public.membership_terms; delete from public.memberships;
-- ---- Harvest Club, undone afterwards so the figures below stay easy to follow
savepoint club;
create function pg_temp.q(u uuid, code text, v text default '30000000-0000-0000-0000-000000000001', n integer default 1) returns jsonb language sql security definer as $$ select public.quote_cart(jsonb_build_array(jsonb_build_object('variant_id', v, 'quantity', n)), code, u, null, null, '29') $$;
insert into public.products (id, category_id, slug, name, status, club_only) values ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', 't-club', 'Member pack', 'active', true);
insert into public.product_variants (id, product_id, label, sku, mrp_paise, selling_price_paise) values ('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000009', '500 g', 'CLUB1', 79900, 79900);
select private.move_stock('30000000-0000-0000-0000-000000000009', 'opening', 2, 0, 0, 10000);
update public.products set club_discount = true where id = '20000000-0000-0000-0000-000000000001';
create temp table old_mrp as select * from public.product_variants where id = '30000000-0000-0000-0000-000000000001'; update public.product_variants set mrp_paise = 49500, selling_price_paise = 49500, discount_kind = 'none', discount_value = 0 where id = '30000000-0000-0000-0000-000000000001';
update public.products set club_discount = false where id <> '20000000-0000-0000-0000-000000000001';
insert into public.coupons (code, kind, value, members_only) values ('CLUB15', 'percent', 15, true), ('TINY1', 'percent', 1, false);
select pg_temp.ok(pg_temp.q(null, null, '30000000-0000-0000-0000-000000000009') #>> '{problems,0,message}' like '%only for Harvest Club%', 'member packs are refused to others');
select pg_temp.ok(pg_temp.q('00000000-0000-0000-0000-00000000000c', 'CLUB15') ->> 'coupon_error' like '%members%', 'member code refused before joining');
select pg_temp.ok((pg_temp.q('00000000-0000-0000-0000-00000000000c', null) ->> 'discount')::int = 0 and (pg_temp.q('00000000-0000-0000-0000-00000000000c', null) ->> 'club_could_save')::int > 0, 'no member price before joining, only what it would save');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000c';
create function pg_temp.join(test boolean, price integer default 39900) returns jsonb language sql security definer as $$ select public.begin_membership('00000000-0000-0000-0000-00000000000c', 'club@test.in', 'Chitra Club', '9333333333', '27', 'Maharashtra', extract(month from private.ist_date(now()))::integer, price, test) $$;
select pg_temp.fails($q$select pg_temp.join(false, 100)$q$, 'join at a made-up price', 'price has changed');
insert into t select 'm1', pg_temp.join(false);
select public.attach_razorpay_order((select (j ->> 'id')::uuid from t where k = 'm1'), 'order_M1');
select pg_temp.ok((select pg_temp.join(false) ->> 'razorpay_order_id' = 'order_M1'), 'pressing Join twice reopens the same checkout');
select pg_temp.ok((select count(*) = 0 from public.memberships), 'no membership before payment');
select pg_temp.fails($q$select public.confirm_razorpay_payment('order_M1', 'pay_M1', 100, 0)$q$, 'a short membership payment', 'does not match');
select public.confirm_razorpay_payment('order_M1', 'pay_M1', 39900, 900); select public.confirm_razorpay_payment('order_M1', 'pay_M1', 39900, 900);
select pg_temp.ok((select count(*) = 1 and min(kind) = 'joined' and min(ends_on) = (private.ist_date(now()) + interval '12 months')::date - 1 from public.membership_terms), 'one verified payment starts exactly one year, however often it is reported');
select pg_temp.ok((select member_no ~ '^MNHC-[2-9A-Z]{4}-[2-9A-Z]{4}$' and birth_month is not null from public.memberships), 'with its own member ID');
select pg_temp.ok((select status = 'delivered' and payment_status = 'paid' from public.orders where razorpay_order_id = 'order_M1'), 'the order is complete');
select pg_temp.ok((select data ->> 'title' = 'Tax Invoice' and tax_paise = round(39900 * 5 / 105.0) and total_paise = 39900 and (data ->> 'interstate')::boolean from public.documents where kind = 'invoice' and order_id = (select (j ->> 'id')::uuid from t where k = 'm1')), 'and has a GST invoice inside the 399');
select pg_temp.fails($q$select pg_temp.join(false)$q$, 'joining again with a year ahead', 'already a member');
-- prices
select pg_temp.ok((select q ->> 'club_offer' = 'birthday' and (q ->> 'discount')::int = greatest(price_paise - round(greatest(mrp_paise, price_paise) * 0.85), 0) from (select pg_temp.q('00000000-0000-0000-0000-00000000000c', null) q) x, public.product_variants v where v.id = '30000000-0000-0000-0000-000000000001'), 'birthday month: 15% off the full price');
update public.memberships set birth_month = 1 + extract(month from private.ist_date(now()))::integer % 12;
select pg_temp.ok((select q ->> 'club_offer' = 'member' and (q ->> 'discount')::int = greatest(price_paise - round(greatest(mrp_paise, price_paise) * 0.9), 0) and (q ->> 'discount')::int > 0 from (select pg_temp.q('00000000-0000-0000-0000-00000000000c', null) q) x, public.product_variants v where v.id = '30000000-0000-0000-0000-000000000001'), 'other months: 10%');
update public.product_variants set selling_price_paise = mrp_paise * 0.8 where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.ok((pg_temp.q('00000000-0000-0000-0000-00000000000c', null) ->> 'discount')::int = 0, 'a jar already 20% off gets nothing more: offers do not add up');
update public.product_variants set selling_price_paise = 49500 where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.ok((pg_temp.q('00000000-0000-0000-0000-00000000000c', null, '30000000-0000-0000-0000-000000000002') ->> 'discount')::int = 0, 'products outside the club get no member price');
select pg_temp.ok((select q ->> 'coupon_code' is null and q ->> 'club_note' like '%TINY1%' and q ->> 'club_offer' = 'member' from (select pg_temp.q('00000000-0000-0000-0000-00000000000c', 'TINY1') q) x), 'a smaller code gives way to the member price');
select pg_temp.ok((select q ->> 'coupon_code' = 'CLUB15' and q ->> 'club_offer' is null and (q ->> 'discount')::int = round(49500 * 0.15) from (select pg_temp.q('00000000-0000-0000-0000-00000000000c', 'CLUB15') q) x), 'a bigger code replaces it, never on top');
select pg_temp.ok(jsonb_array_length(pg_temp.q('00000000-0000-0000-0000-00000000000c', null, '30000000-0000-0000-0000-000000000009') -> 'problems') = 0, 'member packs open to members');
update public.products set members_until = now() + interval '5 days' where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.ok(jsonb_array_length(pg_temp.q(null, null) -> 'problems') = 1 and jsonb_array_length(pg_temp.q('00000000-0000-0000-0000-00000000000c', null) -> 'problems') = 0, 'early access is for members');
update public.products set members_until = now() - interval '1 minute' where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.ok(jsonb_array_length(pg_temp.q(null, null) -> 'problems') = 0, 'and then for everyone');
-- the box
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.save_honey_box('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 1)$q$, 'a box without a membership', 'active Harvest Club');
select pg_temp.ok((select count(*) = 0 from public.memberships) and (select count(*) = 0 from public.membership_terms), 'others cannot see a membership');
select pg_temp.ok(public.my_membership() is null, 'and have none of their own');
select pg_temp.fails($q$select public.begin_membership(auth.uid(), 'x@x.in', 'X Y', '9333333333', '29', 'K', 1, 39900, false)$q$, 'joining without the server', 'denied');
select pg_temp.fails($q$insert into public.membership_terms (membership_id, kind, starts_on, ends_on) values ('50000000-0000-0000-0000-00000000000b', 'complimentary', now(), now())$q$, 'a customer writes their own membership', 'denied');
select pg_temp.fails($q$select public.admin_give_membership('asha@test.in', 12, 'because I want it')$q$, 'a customer gives a free membership', 'Admin');
select pg_temp.fails($q$select * from public.admin_members('', '', 10, 0)$q$, 'a customer lists members', 'Admin');
select pg_temp.act('00000000-0000-0000-0000-00000000000c');
select pg_temp.ok((public.my_membership() ->> 'status') = 'active' and not (public.my_membership() ->> 'can_renew')::boolean, 'the member sees an active membership');
select pg_temp.fails($q$select public.save_honey_box('[{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":1}]', 1)$q$, 'something else in the box', 'our honeys');
select public.save_honey_box('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":2}]', 2);
select public.set_honey_box('pause'); select pg_temp.ok((select status = 'paused' from public.honey_boxes), 'box paused'); select public.set_honey_box('resume');
select pg_temp.server();
select pg_temp.ok((select count(*) = 0 from public.orders where user_id = '00000000-0000-0000-0000-00000000000c' and kind = 'goods'), 'a box orders and charges nothing by itself');
insert into t select 'boxed', public.place_order('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":2}]', null, '00000000-0000-0000-0000-00000000000c', 'club@test.in', '9333333333', pg_temp.addr('29', 'Karnataka'), 'cod', (pg_temp.q('00000000-0000-0000-0000-00000000000c', null, '30000000-0000-0000-0000-000000000001', 2) ->> 'total')::int, null, null);
select pg_temp.ok((select o.honey_box and o.club_offer = 'member' and o.discount_paise > 0 from public.orders o where id = (select (j ->> 'id')::uuid from t where k = 'boxed')) and (select next_on > private.ist_date(now()) + 50 from public.honey_boxes), 'the member buys it with COD at the member price, and its date moves on');
select pg_temp.ok((select data ->> 'coupon_code' = 'Harvest Club' and (data ->> 'discount')::int > 0 from public.documents where kind = 'invoice' and order_id = (select (j ->> 'id')::uuid from t where k = 'boxed')), 'the invoice shows the member discount');
-- admin
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.fails($q$select public.admin_give_membership('asha@test.in', 12, '')$q$, 'a free membership without a reason', 'Say why');
select public.admin_give_membership('asha@test.in', 6, 'Winner of the launch draw');
select pg_temp.ok((select count(*) = 1 from public.membership_terms where kind = 'complimentary' and price_paise = 0 and given_by is not null and reason like 'Winner%'), 'a free membership is recorded as one');
select pg_temp.fails($q$insert into public.membership_terms (membership_id, kind, starts_on, ends_on, price_paise) select id, 'joined', now(), now(), 39900 from public.memberships limit 1$q$, 'an admin invents a paid membership', 'denied');
select pg_temp.ok((select (s ->> 'active')::int = 2 and (s ->> 'revenue')::int = 39900 and (s ->> 'complimentary')::int = 1 from (select public.admin_club_stats() s) x), 'revenue counts the paid one only');
select pg_temp.ok((select count(*) = 1 and min(status) = 'active' from public.admin_members('chitra', 'active', 50, 0)), 'member search');
-- renewal, refund, cancel
select pg_temp.server();
update public.membership_terms set starts_on = starts_on - 340, ends_on = ends_on - 340 where kind = 'joined';
insert into t select 'm2', pg_temp.join(false); select public.attach_razorpay_order((select (j ->> 'id')::uuid from t where k = 'm2'), 'order_M2');
update public.orders set status = 'expired' where razorpay_order_id = 'order_M2';
select public.confirm_razorpay_payment('order_M2', 'pay_M2', 39900, 900);
select pg_temp.ok((select r.kind = 'renewal' and r.starts_on = j.ends_on + 1 from public.membership_terms r, public.membership_terms j where r.order_id = (select (j ->> 'id')::uuid from t where k = 'm2') and j.kind = 'joined'), 'a renewal follows on, even if its payment came late');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
insert into t select 'mr', public.admin_begin_refund((select (j ->> 'id')::uuid from t where k = 'm2'), null, false, 39900, 'upi', 'changed their mind');
select public.finish_refund((select (j ->> 'id')::uuid from t where k = 'mr'), 'U1');
select pg_temp.ok((select ended_why = 'Refunded' from public.membership_terms where order_id = (select (j ->> 'id')::uuid from t where k = 'm2')), 'a full refund ends that year');
select public.admin_cancel_membership((select id from public.memberships where email = 'club@test.in'), 'asked us to close it');
select pg_temp.server();
select pg_temp.ok((pg_temp.q('00000000-0000-0000-0000-00000000000c', null) ->> 'discount')::int = 0 and not (pg_temp.q('00000000-0000-0000-0000-00000000000c', null) ->> 'cod_enabled')::boolean, 'cancelled: no member price, no COD');
-- test payments stay out of the books, and stop counting once real money has come in
update public.payments set method = 'upi' where method = 'razorpay'; update public.memberships set cancelled_at = null;
insert into t select 'sum', private.summary(private.ist_date(now()), private.ist_date(now())); create temp table was as select coalesce(max(last_number), 0) n from private.document_counters where kind = 'invoice';
insert into t select 'm3', pg_temp.join(true); select public.attach_razorpay_order((select (j ->> 'id')::uuid from t where k = 'm3'), 'order_M3'); select public.confirm_razorpay_payment('order_M3', 'pay_M3', 39900, 900);
select pg_temp.ok(private.active_member('00000000-0000-0000-0000-00000000000c') is not null, 'a test payment can be tried end to end');
select pg_temp.ok((select max(last_number) from private.document_counters where kind = 'invoice') = (select n from was) and (select number like 'TEST-%' and status = 'cancelled' from public.documents where kind = 'invoice' and order_id = (select (j ->> 'id')::uuid from t where k = 'm3')), 'its paper takes no invoice number');
select pg_temp.ok(private.summary(private.ist_date(now()), private.ist_date(now())) = (select j from t where k = 'sum'), 'and reports do not change');
update public.payments set method = 'razorpay' where reference = 'pay_M1';
select pg_temp.ok(private.active_member('00000000-0000-0000-0000-00000000000c') is null, 'and it ends with the first real payment');
rollback to club;
select pg_temp.server();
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
insert into public.memberships (id, user_id, member_no, full_name, email) values ('50000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'MNHC-TEST-0001', 'Asha Rao', 'asha@test.in') on conflict do nothing;
insert into public.membership_terms (membership_id, kind, starts_on, ends_on, reason, given_by) values ('50000000-0000-0000-0000-00000000000b', 'complimentary', private.ist_date(now()), private.ist_date(now()) + 364, 'for the test', '00000000-0000-0000-0000-00000000000a');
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
insert into public.coupons (code, kind, value, members_only) values ('CLUB15', 'percent', 15, true) on conflict do nothing;
update public.membership_terms set starts_on = private.ist_date(now()) - 364, ends_on = private.ist_date(now());
select pg_temp.ok(private.cod_member('00000000-0000-0000-0000-00000000000b'), 'COD on the last day of a membership');
update public.membership_terms set starts_on = starts_on - 1, ends_on = ends_on - 1;
select pg_temp.ok(not private.cod_member('00000000-0000-0000-0000-00000000000b'), 'not the day after');
select pg_temp.ok((select public.quote_cart('[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]', 'CLUB15', '00000000-0000-0000-0000-00000000000b', null, null, null) ->> 'coupon_error' like '%members%'), 'nor the member coupon');
select pg_temp.ok(public.run_club_orders() = 0, 'the old automatic deliveries are off for good');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$update public.membership_terms set ends_on = '2099-01-01'$q$, 'a member extends their own year', 'denied');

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

-- ---- emails go out once
select pg_temp.server();
select pg_temp.ok((select count(*) = 2 from public.claim_emails('[{"n":0,"key":"order:x:shipped","kind":"t","recipient":"a@b.in","subject":"s"},{"n":1,"kind":"t","recipient":"a@b.in","subject":"s"}]')), 'two emails may go');
select pg_temp.ok((select count(*) = 0 from public.claim_emails('[{"n":0,"key":"order:x:shipped","kind":"t","recipient":"a@b.in","subject":"s"}]')), 'not again while it is being sent');
select public.finish_emails(jsonb_build_array(jsonb_build_object('id', (select id from public.email_log where dedupe_key = 'order:x:shipped'), 'status', 'sent', 'provider_id', 'p1')));
select pg_temp.ok((select count(*) = 0 from public.claim_emails('[{"n":0,"key":"order:x:shipped","kind":"t","recipient":"a@b.in","subject":"s"}]')), 'nor once it is sent');
update public.email_log set status = 'failed' where dedupe_key = 'order:x:shipped';
select pg_temp.ok((select array_agg(k) @> array['order:x:shipped'] from public.emails_owed(50) k), 'a failed one is owed');
select pg_temp.ok((select count(*) = 1 from public.claim_emails('[{"n":0,"key":"order:x:shipped","kind":"t","recipient":"a@b.in","subject":"s"}]')), 'and may be tried again');
update public.email_log set status = 'failed', attempts = 6 where dedupe_key = 'order:x:shipped';
select pg_temp.ok((select count(*) = 0 from public.claim_emails('[{"n":0,"key":"order:x:shipped","kind":"t","recipient":"a@b.in","subject":"s"}]')), 'but not for ever');
select pg_temp.act('00000000-0000-0000-0000-00000000000b');
select pg_temp.fails($q$select public.claim_emails('[]')$q$, 'a customer claims emails', 'denied');
select pg_temp.fails($q$select public.emails_owed(5)$q$, 'a customer reads owed emails', 'denied');

-- ---- reviews
select pg_temp.server();
create temp table rv as select o.id, i.product_id from public.orders o join public.order_items i on i.order_id = o.id where i.quantity > i.refunded_quantity and i.product_id is not null and o.razorpay_order_id = 'order_T1' limit 1;
update public.orders set status = 'cancelled' where id = (select id from rv);
grant all on rv to authenticated;
select pg_temp.fails($q$select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', '', 5, 'Lovely lovely honey', '')$q$, 'a review of a cancelled order', 'once its order is confirmed');
update public.orders set status = 'confirmed', is_test = true where id = (select id from rv);
select pg_temp.fails($q$select public.submit_review((select id from rv), (select product_id from rv), 'Ravi', '', 5, 'Lovely lovely honey', '')$q$, 'a review of a test order', 'test order');
update public.orders set is_test = false where id = (select id from rv);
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
select pg_temp.fails($q$select public.admin_edit_review((select id from public.reviews limit 1), 'X Y', '', 'Changed by a stranger', false)$q$, 'a customer edits a review', 'admin access');
with u as (update public.reviews set status = 'approved' returning 1) select pg_temp.ok((select count(*) = 0 from u), 'a customer approves nothing');
select pg_temp.fails($q$update public.reviews set rating = 5$q$, 'a customer changes the stars', 'denied');
select pg_temp.act('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) >= 1 from jsonb_array_elements(public.admin_reviews()) r where r ->> 'display_name' = 'Ravi' and r #>> '{order,order_number}' is not null), 'the admin sees which order a review came from');
select public.admin_edit_review((select (r ->> 'id')::uuid from jsonb_array_elements(public.admin_reviews()) r where r ->> 'display_name' = 'Ravi'), 'Ravi', 'Pune', 'Lovely honey, slip put right', false);
select pg_temp.fails($q$update public.reviews set rating = 1$q$, 'even an admin changes the stars', 'denied');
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
