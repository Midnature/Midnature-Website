-- The honey collection: four honeys, six pairs and the Big Basket. Safe to run again.
-- New sizes and packs arrive with NO PRICE and NO STOCK, so none can be bought until both are set in the admin.
-- Words are replaced only where they are still the ones the shop started with. Prices and stock are never touched.
do $$
declare r record; pid uuid; iid uuid; n integer;
  confirm constant text := 'Region to be confirmed';
  keep constant text := E'Keep at room temperature with the lid closed. Raw honey can crystallise; stand the jar in warm water to loosen it.\nNot suitable for babies under 12 months.';
begin
  -- names and story titles
  for r in select * from (values
    ('sundarban-wild-forest-honey', 'Sundarban Wild Forest Honey', 'Sundarban Wild Honey', 'Mangrove Gold', 'SUN', array['Deep amber, with a thin pour', 'A faint savoury finish', 'Good with strong cheese, roasted nuts and black coffee']),
    ('kashmiri-acacia-raw-honey', 'Kashmiri Acacia Raw Honey', 'Kashmiri Acacia Honey', 'White Snow', 'ACA', array['Pale and clear', 'Light, floral and delicately sweet', 'Easy to stir into tea']),
    ('jamun-monofloral-raw-honey', 'Jamun Monofloral Raw Honey', 'Jamun Honey', 'Dark Nectar', 'JAM', array['Dark and full-bodied', 'Less sweet, with a gentle bitterness', 'Good in warm milk, marinades and dressings']),
    ('sidr-reserve-raw-honey', 'Sidr Reserve Raw Honey', 'Sidr Honey', 'Ancient Gold', 'SID', array['Thick, golden and buttery', 'Holds its shape on the spoon', 'Best plain: on bread or with dates'])
  ) v (slug, was, name, tag, code, points) loop
    select id into pid from public.products where slug = r.slug;
    if pid is null then raise exception 'Missing %', r.slug; end if;
    update public.products set name = case when name = r.was then r.name else name end, tagline = coalesce(tagline, r.tag), highlights = case when highlights = '{}' then r.points else highlights end where id = pid;
    update public.product_variants set sort_order = 2 where product_id = pid and sku = 'MN-' || r.code || '-250' and sort_order = 0;
    insert into public.product_variants (product_id, label, sku, weight_grams, is_active, sort_order)
    select pid, s.label, 'MN-' || r.code || '-' || s.code, s.grams, false, s.n from (values ('150 g', '150', 150, 1), ('500 g', '500', 500, 3), ('1 kg (2 × 500 g)', '1KG', 1000, 4)) s (label, code, grams, n)
    on conflict (sku) do nothing;
  end loop;
  update public.products set story_image_url = '/images/mangrove-dawn.jpg' where slug = 'sundarban-wild-forest-honey' and story_image_url is null;

  -- places that aren't confirmed yet are no longer stated
  update public.products set origin = confirm where slug = 'jamun-monofloral-raw-honey' and origin = 'Shivalik Foothills';
  update public.products set origin = confirm where slug = 'sidr-reserve-raw-honey' and origin = 'Rajasthan';
  update public.products set description = replace(description, 'From jamun trees in flower along the Shivalik foothills. Dark', 'Dark') where slug = 'jamun-monofloral-raw-honey';
  update public.products set description = replace(description, 'Sidr trees flower briefly, so this honey comes in small batches. It is thick, golden and buttery, and it holds', 'Thick, golden and buttery, this honey holds') where slug = 'sidr-reserve-raw-honey';
  update public.products set short_description = 'Thick, golden and buttery' where slug = 'sidr-reserve-raw-honey' and short_description = 'Rare desert blossom, thick golden texture';
  update public.categories set description = 'Four honeys, from pale and floral to dark and rich.' where slug = 'honey' and description = 'Raw, single-origin honeys from Indian valleys and forests.';
  update public.categories set description = 'Two honeys, paired, and one basket that holds all four.' where slug = 'combos' and description = 'Two honeys, paired. A good way to taste how much a place changes the jar.';

  -- pairs, in the order given, and the basket
  for r in select * from (values
    (1, 'acacia-sidr', 'Acacia + Sidr', 'Kashmiri Acacia + Sidr', 'Everyday honey meets the reserve jar', 'Pale and floral beside thick and golden', 'MN-ACA-SID-250', array['kashmiri-acacia-raw-honey', 'sidr-reserve-raw-honey']),
    (2, 'acacia-sundarban', 'Acacia + Sundarban', 'Kashmiri Acacia + Sundarban', '', 'The lightest and the wildest, side by side', 'MN-ACA-SUN-250', array['kashmiri-acacia-raw-honey', 'sundarban-wild-forest-honey']),
    (3, 'acacia-jamun', 'Acacia + Jamun', 'Kashmiri Acacia + Jamun', '', 'One pale and floral, one dark and herbal', 'MN-ACA-JAM-250', array['kashmiri-acacia-raw-honey', 'jamun-monofloral-raw-honey']),
    (4, 'sidr-sundarban', '', 'Sidr + Sundarban', '', 'Thick and golden beside dark and savoury', 'MN-SID-SUN-250', array['sidr-reserve-raw-honey', 'sundarban-wild-forest-honey']),
    (5, 'sidr-jamun', '', 'Sidr + Jamun', '', 'Buttery gold beside deep caramel', 'MN-SID-JAM-250', array['sidr-reserve-raw-honey', 'jamun-monofloral-raw-honey']),
    (6, 'sundarban-jamun', 'Sundarban + Jamun', 'Jamun + Sundarban', 'Two dark honeys from forest and foothill', 'Two dark honeys, one herbal, one savoury', 'MN-SUN-JAM-250', array['jamun-monofloral-raw-honey', 'sundarban-wild-forest-honey']),
    (7, 'the-big-basket', '', 'The Big Basket', '', 'All four honeys together, 150 g of each', 'MN-BASKET-600', array['kashmiri-acacia-raw-honey', 'sundarban-wild-forest-honey', 'jamun-monofloral-raw-honey', 'sidr-reserve-raw-honey'])
  ) v (n, slug, was, name, short_was, short, sku, items) loop
    select id into pid from public.products where slug = r.slug;
    if pid is null then
      insert into public.products (category_id, slug, name, short_description, status, sort_order, storage_info) values ((select id from public.categories where slug = 'combos'), r.slug, r.name, r.short, 'coming_soon', r.n, keep) returning id into pid;
      insert into public.product_variants (product_id, label, sku, weight_grams, is_active) values (pid, case when r.n = 7 then '4 × 150 g (600 g)' else '250 g + 250 g' end, r.sku, case when r.n = 7 then 600 else 500 end, false);
    else
      update public.products set name = case when name = r.was then r.name else name end, short_description = case when short_description = r.short_was then r.short else short_description end, sort_order = r.n where id = pid;
    end if;
    update public.products set description = coalesce(description, case when r.n = 7 then E'One basket, the whole collection: Kashmiri Acacia, Sundarban, Jamun and Sidr, 150 g of each and 600 g in all.\n\nA good place to start if you haven''t found your favourite yet, and an easy gift for someone who loves honey.'
      else 'Two 250 g jars to open side by side, so you can taste how different two honeys can be.' end) where id = pid;
    for n in 1 .. cardinality(r.items) loop
      select id into iid from public.products where slug = r.items[n];
      insert into public.product_contents (product_id, item_id, size_label, sort_order) values (pid, iid, case when r.n = 7 then '150 g' else '250 g' end, n) on conflict do nothing;
    end loop;
  end loop;

  -- the assistant's hello, only if it was never edited
  update public.chat_settings set welcome = E'Hello, I''m MIHI, MIDNATURE''s automated shopping assistant.\n\n“The world is full of little wonders. I just happen to notice them.”\n\nTell me what you like, and I''ll help you find your honey.'
  where welcome like 'Namaste! Welcome to MIDNATURE.%I''m your personal shopping assistant.%';
end $$;
