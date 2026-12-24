-- MIDNATURE: who can do what. Start from nothing, then allow only what is needed.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
alter table private.document_counters enable row level security;
alter table private.rate_limits enable row level security;

grant execute on function public.is_admin() to anon, authenticated;
-- Each of these checks for an admin itself before doing anything.
grant execute on function
  public.admin_receive_stock(uuid, integer, integer, text, text, boolean),
  public.admin_adjust_stock(uuid, text, integer, text),
  public.admin_set_order_status(uuid, public.order_status, text, text, text, text, date),
  public.admin_record_payment(uuid, text, text),
  public.admin_begin_refund(uuid, jsonb, boolean, integer, text, text),
  public.finish_refund(uuid, text),
  public.admin_cancel_order(uuid, text, boolean),
  public.admin_archive_or_delete_product(uuid),
  public.admin_save_product(jsonb),
  public.admin_report(date, date, text[]),
  public.admin_months(integer),
  public.admin_attention(),
  public.admin_coupon_usage(),
  public.generate_monthly_report(date),
  public.set_club_membership(uuid, text),
  public.admin_chat_reply(uuid, text),
  public.admin_log(text, text, text, jsonb),
  public.admin_chat_stats(integer)
to authenticated;
-- place_order, quote_cart, confirm_razorpay_payment, attach_razorpay_order, fail_refund,
-- expire_unpaid_orders, join_club, run_club_orders and hit_rate_limit stay with the server's secret key only.

-- ------------------------------------------------------- the public catalogue
grant select on public.club_plans, public.recipes, public.lab_reports, public.categories, public.products, public.product_images, public.product_variants,
  public.store_settings, public.announcements to anon, authenticated;

create policy "Anyone sees active categories" on public.categories for select using (is_active or (select public.is_admin()));
create policy "Anyone sees published products" on public.products for select
  using ((status <> 'draft' and archived_at is null) or (select public.is_admin()));
create policy "Anyone sees images of visible products" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "Anyone sees active sizes" on public.product_variants for select
  using ((is_active and exists (select 1 from public.products p where p.id = product_id)) or (select public.is_admin()));
create policy "Anyone reads store settings" on public.store_settings for select using (true);
create policy "Anyone sees live announcements" on public.announcements for select using (
  (is_active and coalesce(starts_at, '-infinity') <= now() and coalesce(ends_at, 'infinity') > now()) or (select public.is_admin()));

grant insert, update, delete on public.categories, public.product_images, public.announcements to authenticated;
grant insert, update on public.products to authenticated; -- removal goes through admin_archive_or_delete_product
grant insert (product_id, label, sku, mrp_paise, selling_price_paise, discount_kind, discount_value, weight_grams, is_active, sort_order),
  update (label, sku, mrp_paise, selling_price_paise, discount_kind, discount_value, weight_grams, is_active, sort_order),
  delete on public.product_variants to authenticated;
grant update on public.store_settings to authenticated;

create policy "Admins manage categories" on public.categories for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage products" on public.products for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage images" on public.product_images for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage sizes" on public.product_variants for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage announcements" on public.announcements for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins edit store settings" on public.store_settings for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

grant insert, update, delete on public.club_plans, public.recipes, public.lab_reports to authenticated;
create policy "Anyone sees active plans" on public.club_plans for select using (is_active or (select public.is_admin()));
create policy "Anyone sees published recipes" on public.recipes for select using (is_published or (select public.is_admin()));
create policy "Anyone sees published lab reports" on public.lab_reports for select using (is_published or (select public.is_admin()));
create policy "Admins manage plans" on public.club_plans for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage recipes" on public.recipes for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage lab reports" on public.lab_reports for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ----------------------------------------------------------- customers' own data
grant select on public.club_members to authenticated;
create policy "Own membership or admin" on public.club_members for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.profiles, public.addresses, public.orders, public.order_items, public.order_events, public.documents to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert, update, delete on public.addresses to authenticated;

create policy "Own profile or admin" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "Edit own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Own addresses" on public.addresses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Admins read addresses" on public.addresses for select to authenticated using ((select public.is_admin()));
create policy "Own orders or admin" on public.orders for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Items of visible orders" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "Events of visible orders" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "Documents of visible orders" on public.documents for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

grant select (id, product_id, display_name, rating, body, status, created_at) on public.reviews to anon, authenticated;
grant insert (user_id, product_id, display_name, rating, body) on public.reviews to authenticated;
grant update (status), delete on public.reviews to authenticated;
create policy "Anyone reads approved reviews" on public.reviews for select using (status = 'approved' or (select public.is_admin()));
create policy "Buyers review what they received" on public.reviews for insert to authenticated with check (
  user_id = (select auth.uid()) and status = 'pending' and exists (
    select 1 from public.orders o join public.order_items i on i.order_id = o.id
    where o.user_id = (select auth.uid()) and o.status = 'delivered' and i.product_id = reviews.product_id));
create policy "Admins moderate reviews" on public.reviews for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete reviews" on public.reviews for delete to authenticated using ((select public.is_admin()));

-- ------------------------------------------------------------------ admin only
grant select on public.admin_users, public.business_settings, public.inventory, public.stock_movements, public.coupons, public.payments,
  public.refunds, public.expense_categories, public.expenses, public.monthly_reports, public.contact_enquiries,
  public.newsletter_subscribers, public.product_alerts, public.audit_log, public.chat_settings, public.chat_faqs, public.chat_sessions,
  public.chat_messages, public.support_tickets to authenticated;
grant update on public.chat_settings to authenticated;
grant insert, update, delete on public.chat_faqs to authenticated;
grant update (status, assigned_to, admin_seen_at) on public.chat_sessions to authenticated;
grant update (status, assigned_to, note, resolved_at) on public.support_tickets to authenticated;
-- chat_codes is granted to nobody: only the server's secret key can read one-time codes.
grant update on public.business_settings to authenticated;
grant update (low_stock_at) on public.inventory to authenticated;
grant insert, update, delete on public.coupons, public.expense_categories to authenticated;
grant insert, update on public.expenses to authenticated; -- expenses are voided, never deleted
grant update (status), delete on public.contact_enquiries to authenticated;
grant delete on public.newsletter_subscribers, public.product_alerts to authenticated;

do $$
declare t text;
begin
  foreach t in array array['admin_users', 'business_settings', 'inventory', 'stock_movements', 'coupons', 'payments', 'refunds',
    'expense_categories', 'expenses', 'monthly_reports', 'contact_enquiries', 'newsletter_subscribers', 'product_alerts', 'audit_log', 'chat_settings', 'chat_faqs', 'chat_sessions',
    'chat_messages', 'support_tickets', 'chat_codes'] loop
    execute format('create policy "Admins only" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

-- ------------------------------------------------------------- product media
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('product-videos', 'product-videos', true, 52428800, array['video/mp4', 'video/webm']),
  ('lab-reports', 'lab-reports', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "Admins manage product media" on storage.objects for all to authenticated
  using (bucket_id in ('product-images', 'product-videos', 'lab-reports') and (select public.is_admin()))
  with check (bucket_id in ('product-images', 'product-videos', 'lab-reports') and (select public.is_admin()));
