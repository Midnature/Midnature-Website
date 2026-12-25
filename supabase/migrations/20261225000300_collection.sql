-- MIDNATURE: the honey collection. Story titles, highlights, what a combo holds, and sizes waiting for a price.
-- Only adds columns, a table and rules. No product, price or stock is changed here.

alter table public.products
  add column tagline text check (length(tagline) <= 40),          -- a title such as Mangrove Gold
  add column highlights text[] not null default '{}' check (cardinality(highlights) <= 6),
  add column story_image_url text check (length(story_image_url) <= 600),
  add column coming_sizes text[] not null default '{}';           -- kept by a trigger, never typed

-- A size can be prepared before its price is decided. It can't be put on sale until it has one.
alter table public.product_variants alter column mrp_paise drop not null, alter column selling_price_paise drop not null, alter column price_paise drop not null,
  add constraint on_sale_needs_price check (not is_active or (mrp_paise is not null and selling_price_paise is not null)),
  add constraint both_prices_or_none check ((mrp_paise is null) = (selling_price_paise is null));

create function private.note_coming_sizes() returns trigger language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.product_id, old.product_id); s text[];
begin
  select coalesce(array_agg(label order by sort_order, weight_grams), '{}') into s from public.product_variants where product_id = pid and not is_active and selling_price_paise is null;
  update public.products set coming_sizes = s where id = pid and coming_sizes is distinct from s;
  return null;
end $$;
create trigger coming_sizes after insert or update or delete on public.product_variants for each row execute function private.note_coming_sizes();

-- What is inside a combo or basket. It describes the pack; each pack still has its own stock.
create table public.product_contents (
  product_id uuid not null references public.products (id) on delete cascade,
  item_id uuid not null references public.products (id) on delete cascade,
  size_label text not null check (length(size_label) between 1 and 40),
  quantity integer not null default 1 check (quantity between 1 and 20),
  sort_order integer not null default 0,
  primary key (product_id, item_id),
  check (product_id <> item_id)
);
create index product_contents_item_idx on public.product_contents (item_id);
revoke all on public.product_contents from anon, authenticated;
alter table public.product_contents enable row level security;
grant all on public.product_contents to service_role;
grant select on public.product_contents to anon, authenticated;
grant insert, update, delete on public.product_contents to authenticated;
create policy "Anyone sees what visible packs hold" on public.product_contents for select
  using (exists (select 1 from public.products p where p.id = product_contents.product_id) and exists (select 1 from public.products p where p.id = product_contents.item_id));
create policy "Admins manage contents" on public.product_contents for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select (tagline, highlights, story_image_url, coming_sizes) on public.products to anon, authenticated;

-- The admin's Save product also keeps the new fields. Anything an older page doesn't send is left as it is.
do $patch$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.admin_save_product(jsonb)'::regprocedure);
  a := 'seo_title = nullif(p ->> ''seo_title'', ''''),';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'admin_save_product is not as expected'; end if;
  d := replace(d, a, a || '
    tagline = case when p ? ''tagline'' then nullif(p ->> ''tagline'', '''') else tagline end,
    story_image_url = case when p ? ''story_image_url'' then nullif(p ->> ''story_image_url'', '''') else story_image_url end,
    highlights = case when jsonb_typeof(p -> ''highlights'') = ''array'' then array(select jsonb_array_elements_text(p -> ''highlights'')) else highlights end,');
  b := 'delete from public.product_images where product_id = pid;';
  if (length(d) - length(replace(d, b, ''))) <> length(b) then raise exception 'admin_save_product is not as expected'; end if;
  d := replace(d, b, 'if jsonb_typeof(p -> ''contents'') = ''array'' then
    delete from public.product_contents where product_id = pid;
    insert into public.product_contents (product_id, item_id, size_label, quantity, sort_order)
    select pid, (x ->> ''item_id'')::uuid, x ->> ''size_label'', coalesce((x ->> ''quantity'')::integer, 1), o from jsonb_array_elements(p -> ''contents'') with ordinality y(x, o);
  end if;
  ' || b);
  execute d;
end $patch$;
create trigger audit after insert or update or delete on public.product_contents for each row execute function private.write_audit();
revoke execute on all functions in schema private from public, anon, authenticated;
