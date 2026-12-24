-- OPTIONAL. Fills the shop with the products shown in the MIDNATURE reference design. Run after seed.sql.
--
-- Everything arrives with NO STOCK, so it is on show but nobody can buy it until you have checked each
-- price and added stock in the admin.
--   * Combo prices are the ones visible in the design.
--   * Single 250 g prices were worked out from the combos' struck-through totals (828, 778, 948, 808).
--   * The other two pairs, and the 500 g and 1 kg sizes, had no readable price, so they are left for you to add.
do $$
declare c record; pid uuid; r record;
begin
  for r in select * from (values
    ('monofloral', 'kashmiri-acacia-raw-honey', 'Kashmiri Acacia Raw Honey', 'Light, floral and delicately sweet', 'Kashmir Valley', null, 'acacia', 'ACA', 39900, 39900, '250 g', true, 1,
      E'Acacia honey is pale, clear and slow to crystallise. It tastes of blossom first and sweetness second, which makes it the easiest honey to stir into tea without changing the tea.\n\nTry it over curd, on warm toast, or straight from the spoon.'),
    ('wild-forest', 'sundarban-wild-forest-honey', 'Sundarban Wild Forest Honey', 'Dark mangrove nectar with a savoury edge', 'Sundarbans', 'Wild origin', 'sundarban', 'SUN', 42900, 42900, '250 g', true, 2,
      E'Gathered where the forest meets the tide. Mangrove nectar gives this honey its deep amber colour, thin pour and faint savoury finish.\n\nGood with strong cheese, roasted nuts and black coffee.'),
    ('monofloral', 'jamun-monofloral-raw-honey', 'Jamun Monofloral Raw Honey', 'Deep caramel with herbal notes', 'Shivalik Foothills', null, 'jamun', 'JAM', 37900, 37900, '250 g', true, 3,
      E'From jamun trees in flower along the Shivalik foothills. Dark, full-bodied and less sweet on the tongue than most honeys, with a gentle bitterness at the end.\n\nTry it in warm milk, marinades and dressings.'),
    ('monofloral', 'sidr-reserve-raw-honey', 'Sidr Reserve Raw Honey', 'Rare desert blossom, thick golden texture', 'Rajasthan', 'Limited batch', 'sidr', 'SID', 54900, 54900, '250 g', true, 4,
      E'Sidr trees flower briefly, so this honey comes in small batches. It is thick, golden and buttery, and it holds its shape on the spoon.\n\nBest eaten plainly: on bread, with dates, or on its own.'),
    ('combos', 'acacia-sundarban', 'Acacia + Sundarban', 'The lightest and the wildest, side by side', 'Paired harvest', null, 'acacia-sundarban', 'ACA-SUN', 82800, 69900, '250 g + 250 g', false, 1, null),
    ('combos', 'acacia-jamun', 'Acacia + Jamun', 'One pale and floral, one dark and herbal', 'Paired harvest', null, 'acacia-jamun', 'ACA-JAM', 77800, 65900, '250 g + 250 g', false, 2, null),
    ('combos', 'acacia-sidr', 'Acacia + Sidr', 'Everyday honey meets the reserve jar', 'Paired harvest', null, 'acacia-sidr', 'ACA-SID', 94800, 80900, '250 g + 250 g', false, 3, null),
    ('combos', 'sundarban-jamun', 'Sundarban + Jamun', 'Two dark honeys from forest and foothill', 'Paired harvest', null, 'sundarban-jamun', 'SUN-JAM', 80800, 68900, '250 g + 250 g', false, 4, null)
  ) v (cat, slug, name, short, origin, badge, img, sku, mrp, price, size, featured, n, body) loop
    if exists (select 1 from public.products where slug = r.slug) then continue; end if;
    insert into public.products (category_id, slug, name, short_description, description, origin, badge, status, is_featured, sort_order, storage_info)
    values ((select id from public.categories where slug = r.cat), r.slug, r.name, r.short, r.body, r.origin, r.badge, 'active', r.featured, r.n,
      E'Keep at room temperature with the lid closed. Raw honey can crystallise; stand the jar in warm water to loosen it.\nNot suitable for babies under 12 months.')
    returning id into pid;
    insert into public.product_variants (product_id, label, sku, mrp_paise, selling_price_paise, weight_grams)
    values (pid, r.size, 'MN-' || r.sku || '-250', r.mrp, r.price, case when r.cat = 'combos' then 500 else 250 end);
    insert into public.product_images (product_id, url, alt, sort_order) values (pid, '/images/' || r.img || '.jpg', r.name || ' by MIDNATURE', 1);
  end loop;
  for r in select * from (values
    ('a2-desi-cow-bilona-ghee', 'A2 Desi Cow Bilona Ghee', 'Hand-churned curd ghee from indigenous cows, in small batches.', '/images/ghee.jpg', 1),
    ('wood-pressed-mustard-oil', 'Wood-Pressed Mustard Oil', 'Cold-pressed the traditional kachi ghani way.', null, 2),
    ('jaggery-and-spices', 'Jaggery & Spices', 'Sugarcane jaggery and single-origin heirloom spices.', null, 3)
  ) v (slug, name, short, img, n) loop
    if exists (select 1 from public.products where slug = r.slug) then continue; end if;
    insert into public.products (category_id, slug, name, short_description, status, sort_order)
    values ((select id from public.categories where slug = 'ghee'), r.slug, r.name, r.short, 'coming_soon', r.n) returning id into pid;
    if r.img is not null then insert into public.product_images (product_id, url, alt) values (pid, r.img, r.name || ' by MIDNATURE'); end if;
  end loop;
end $$;

update public.store_settings set marquee = array['Pure, unheated raw honey', 'Lab tested', 'No added sugar', 'Direct from Kashmir and the Sundarbans']
where marquee = '{}';

insert into public.recipes (slug, title, minutes, kind, summary, ingredients, steps, is_published, sort_order) values
  ('honey-glazed-dry-fruits', 'Honey-Glazed Dry Fruits', 12, 'Snack', 'Almonds, walnuts and cashews in a thin, crackling honey coat.',
    array['1 cup almonds', '½ cup walnuts', '½ cup cashews', '3 tbsp thick honey', '1 tsp ghee', 'A pinch of salt'],
    array['Warm the ghee in a pan on low heat and toast the nuts for 5 minutes, stirring.', 'Take the pan off the heat. Stir in the honey and salt until every nut is coated.', 'Spread on baking paper, separate with a fork and leave until set.'], true, 1),
  ('oat-pancakes-honey-drizzle', 'Oat Pancakes & Raw Honey Drizzle', 15, 'Breakfast', 'Soft oat and banana pancakes, finished with honey instead of syrup.',
    array['1 cup rolled oats', '1 ripe banana', '1 egg', '½ cup milk', '1 tsp baking powder', 'Ghee for the pan', 'Honey to finish'],
    array['Blend the oats, banana, egg, milk and baking powder until smooth. Rest for 5 minutes.', 'Cook small ladlefuls in a little ghee over medium heat, 2 minutes a side.', 'Stack, and pour the honey over once they are off the heat.'], true, 2),
  ('iced-honey-mint-green-tea', 'Iced Honey Mint Green Tea', 5, 'Drink', 'Cold green tea with crushed mint, lime and just enough honey.',
    array['1 green tea bag', '200 ml hot water', '1 tbsp light honey', '8 mint leaves', 'Juice of ½ lime', 'Ice'],
    array['Steep the tea for 2 minutes, take out the bag and let it cool until warm.', 'Stir in the honey, then the lime juice.', 'Crush the mint in a tall glass, fill with ice and pour the tea over.'], true, 3),
  ('yogurt-wild-honey-parfait', 'Yogurt & Wild Honey Parfait', 5, 'Dessert', 'Thick curd layered with roasted nuts, berries and forest honey.',
    array['1 cup hung curd', '2 tbsp forest honey', '½ cup strawberries, sliced', '2 tbsp roasted almonds, chopped'],
    array['Whisk the curd until creamy.', 'Layer curd, fruit, nuts and honey in a glass. Repeat.', 'Finish with a last spoon of honey and serve cold.'], true, 4),
  ('haldi-honey-milk', 'Haldi Honey Milk', 7, 'Drink', 'Turmeric milk with pepper and cardamom, sweetened off the heat.',
    array['1 cup milk', '½ tsp turmeric', 'A pinch of black pepper', '1 cardamom pod, crushed', '2 tsp dark honey'],
    array['Simmer the milk with the turmeric, pepper and cardamom for 4 minutes.', 'Strain into a cup and wait until it is comfortable to sip.', 'Stir in the honey and drink warm.'], true, 5),
  ('honey-lemon-dressing', 'Honey Lemon Dressing', 3, 'Everyday', 'Three minutes, one jar, and most salads are sorted.',
    array['3 tbsp oil', '1½ tbsp lemon juice', '2 tsp honey', '1 tsp mustard', 'Salt and pepper'],
    array['Put everything in a clean jar.', 'Close the lid and shake hard until it turns creamy.', 'Taste, adjust the lemon, and use within three days from the fridge.'], true, 6),
  ('honey-chilli-paneer', 'Honey Chilli Paneer', 20, 'Dinner', 'Crisp paneer in a sticky glaze that is sweet first and hot after.',
    array['250 g paneer, cubed', '2 tbsp cornflour', '2 tbsp oil', '3 garlic cloves, chopped', '1 tbsp soy sauce', '1 tbsp chilli sauce', '2 tbsp honey', 'Spring onion'],
    array['Toss the paneer in cornflour and fry in the oil until golden. Set aside.', 'Soften the garlic, add both sauces and 2 tbsp water, and bubble for a minute.', 'Return the paneer, take off the heat, fold in the honey and top with spring onion.'], true, 7),
  ('honey-ghee-toast', 'Honey & Ghee Toast', 4, 'Breakfast', 'Hot toast, cold ghee, a slow pour of honey and flaky salt.',
    array['2 thick slices of bread', '1 tbsp ghee', '1 tbsp honey', 'Flaky salt'],
    array['Toast the bread until deeply golden.', 'Spread with ghee while it is hot.', 'Pour the honey over and finish with a little salt.'], true, 8)
on conflict (slug) do nothing;
