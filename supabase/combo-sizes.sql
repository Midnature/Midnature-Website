-- A second size, 500 g + 500 g, for the six pairs. Safe to run again. No existing size, price or stock is changed, and The Big Basket isn't touched.
-- The MRP is what the two 500 g jars cost one by one. New sizes start with no stock.
insert into public.product_variants (product_id, label, sku, mrp_paise, selling_price_paise, weight_grams, is_active, sort_order)
select p.id, '500 g + 500 g', v.sku, v.mrp * 100, v.price * 100, 1000, true, 2
from (values
  ('acacia-sidr', 'MN-ACA-SID-500', 1778, 1509), ('acacia-sundarban', 'MN-ACA-SUN-500', 1548, 1309), ('acacia-jamun', 'MN-ACA-JAM-500', 1458, 1239),
  ('sidr-sundarban', 'MN-SID-SUN-500', 1828, 1549), ('sidr-jamun', 'MN-SID-JAM-500', 1738, 1469), ('sundarban-jamun', 'MN-SUN-JAM-500', 1508, 1279)
) v (slug, sku, mrp, price) join public.products p on p.slug = v.slug
on conflict (sku) do nothing;

-- the words that spoke of one size only
update public.product_contents c set size_label = '250 g or 500 g' from public.products p
where p.id = c.product_id and p.slug in ('acacia-sidr', 'acacia-sundarban', 'acacia-jamun', 'sidr-sundarban', 'sidr-jamun', 'sundarban-jamun') and c.size_label = '250 g';
update public.products set description = replace(description, 'Two 250 g jars', 'Two jars')
where slug in ('acacia-sidr', 'acacia-sundarban', 'acacia-jamun', 'sidr-sundarban', 'sidr-jamun', 'sundarban-jamun') and description like '%Two 250 g jars%';
