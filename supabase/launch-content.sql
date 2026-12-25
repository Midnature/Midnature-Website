-- The rest of the shop's words, prices, pictures and the welcome offer. Run after honey-collection.sql. Safe to run again:
-- a price is only filled in where there is none, a story only where it is still the first draft, and stock is never touched.
do $$
declare r record; pid uuid;
begin
  -- MRP and selling price in rupees. Two-jar sizes and packs show what the jars cost one by one as the MRP.
  for r in select * from (values
    ('MN-ACA-150', 259, 259), ('MN-ACA-500', 749, 749), ('MN-ACA-1KG', 1498, 1399),
    ('MN-SUN-150', 279, 279), ('MN-SUN-500', 799, 799), ('MN-SUN-1KG', 1598, 1499),
    ('MN-JAM-150', 249, 249), ('MN-JAM-500', 709, 709), ('MN-JAM-1KG', 1418, 1329),
    ('MN-SID-150', 359, 359), ('MN-SID-500', 1029, 1029), ('MN-SID-1KG', 2058, 1929),
    ('MN-SID-SUN-250', 978, 829), ('MN-SID-JAM-250', 928, 789), ('MN-BASKET-600', 1146, 979)
  ) v (sku, mrp, price) loop
    update public.product_variants set mrp_paise = r.mrp * 100, selling_price_paise = r.price * 100, is_active = true where sku = r.sku and selling_price_paise is null;
  end loop;

  for r in select * from (values
    ('sidr-sundarban', 'Sidr and Sundarban honey jars', 'Paired harvest'), ('sidr-jamun', 'Sidr and Jamun honey jars', 'Paired harvest'), ('the-big-basket', 'Four honey jars: Kashmiri Acacia, Sundarban, Jamun and Sidr', 'The whole collection')
  ) v (slug, alt, origin) loop
    select id into pid from public.products where slug = r.slug;
    update public.products set status = 'active', origin = coalesce(origin, r.origin) where id = pid and status = 'coming_soon';
    insert into public.product_images (product_id, url, alt, sort_order) select pid, '/images/' || r.slug || '.jpg', r.alt, 0 where not exists (select 1 from public.product_images where product_id = pid);
  end loop;

  -- the four stories
  for r in select * from (values
    ('kashmiri-acacia-raw-honey', 'Acacia honey is pale%', E'Fresh snow has a kind of quiet to it. So does this honey.\n\nWhite Snow is the palest jar we make: clear, light and slow to crystallise. It tastes of blossom first and sweetness second, which makes it the easiest honey to stir into tea without changing the tea.\n\nTry it over curd, on warm toast, or straight from the spoon while the house is still asleep.'),
    ('sundarban-wild-forest-honey', 'Gathered where%', E'In the Sundarbans, the forest stands with its feet in the tide. Roots rise out of the mud, the water comes and goes twice a day, and the light arrives green through the leaves.\n\nMangrove Gold is gathered where the forest meets that water. Mangrove nectar gives it a deep amber colour, a thin pour and a faint savoury finish. It tastes less like a sweetener and more like a place.\n\nGood with strong cheese, roasted nuts and black coffee.'),
    ('jamun-monofloral-raw-honey', 'Dark, full-bodied%', E'Anyone who grew up near a jamun tree remembers the purple tongue. The fruit gets all the attention. The bees are there earlier, for the flowers.\n\nDark Nectar is what they make of them: dark, full-bodied and less sweet on the tongue than most honeys, with deep caramel up front and a gentle bitterness at the end. It is the one for people who say they don''t like honey.\n\nTry it in warm milk, marinades and dressings.'),
    ('sidr-reserve-raw-honey', 'Thick, golden and buttery, this honey%', E'Some honeys run. This one takes its time.\n\nSidr is an old tree of the jujube family, a relative of the ber many of us grew up picking. Ancient Gold is thick, golden and buttery, and it holds its shape on the spoon. It asks to be tasted slowly, and by itself.\n\nBest eaten plainly: on bread, with dates, or on its own.'),
    ('acacia-sidr', 'Two 250 g jars%', E'White Snow and Ancient Gold. One pours like water and tastes of blossom. The other barely pours at all.\n\nTwo 250 g jars: one for tea in the morning, one for bread and dates at night.'),
    ('acacia-sundarban', 'Two 250 g jars%', E'White Snow and Mangrove Gold, our lightest honey beside our wildest. Taste them one after the other and you''ll see how much a place can change a jar.\n\nTwo 250 g jars: pale for curd and tea, amber for cheese and coffee.'),
    ('acacia-jamun', 'Two 250 g jars%', E'White Snow and Dark Nectar: the first is all flowers, the second all caramel and herbs.\n\nTwo 250 g jars. Keep the pale one by the teapot and the dark one by the stove.'),
    ('sidr-sundarban', 'Two 250 g jars%', E'Ancient Gold and Mangrove Gold. One is thick and buttery, the other thin and faintly savoury, and both are golden in their own way.\n\nTwo 250 g jars for someone who likes honey with character.'),
    ('sidr-jamun', 'Two 250 g jars%', E'Ancient Gold and Dark Nectar, the two richest honeys we make. Butter in one jar, deep caramel in the other.\n\nTwo 250 g jars, best after dinner, with a spoon each.'),
    ('sundarban-jamun', 'Two 250 g jars%', E'Dark Nectar and Mangrove Gold, for people who find most honey too sweet. One is herbal, with a gentle bitterness. The other has a savoury edge.\n\nTwo 250 g jars that do as well in the kitchen as at the table.'),
    ('the-big-basket', 'One basket, the whole%', E'White Snow, Mangrove Gold, Dark Nectar and Ancient Gold: the whole collection in one basket, 150 g of each and 600 g in all.\n\nOpen all four and start with the palest. By the last spoon you''ll have a favourite, and everyone at the table will have a different one.\n\nA good place to begin, and an easy gift.')
  ) v (slug, was, story) loop
    update public.products set description = r.story where slug = r.slug and description like r.was;
  end loop;

  -- the picture beside two of the stories, only where none was chosen
  update public.products set story_image_url = '/images/jamun-tree.jpg' where slug = 'jamun-monofloral-raw-honey' and story_image_url is null;
  update public.products set story_image_url = '/images/jujube-branch.jpg' where slug = 'sidr-reserve-raw-honey' and story_image_url is null;

  -- what search engines show
  update public.products set seo_description = left(name || coalesce(', ' || tagline, '') || '. ' || rtrim(short_description, '.') || '. From MIDNATURE.', 160) where seo_description is null and short_description is not null and status = 'active';

  -- the welcome offer: 10% off a first order, once for each customer
  insert into public.coupons (code, description, kind, value, first_order_only, per_customer_limit, share_in_chat) values ('WELCOME10', '10% off your first order', 'percent', 10, true, 1, true) on conflict (code) do nothing;
  update public.store_settings set welcome_enabled = true, welcome_code = 'WELCOME10' where welcome_code is null;
end $$;
