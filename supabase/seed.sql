-- Collections from the MIDNATURE design. Safe to run more than once.
insert into public.categories (slug, name, description, image_url, sort_order) values
  ('honey', 'Pure Honey', 'Raw, single-origin honeys from Indian valleys and forests.', '/images/acacia.jpg', 1),
  ('combos', 'Honey Combos', 'Two honeys, paired. A good way to taste how much a place changes the jar.', '/images/acacia-sundarban.jpg', 4),
  ('ghee', 'Ghee & Pantry', 'Traditional kitchen staples, made slowly.', '/images/ghee.jpg', 5)
on conflict (slug) do nothing;
insert into public.categories (slug, name, parent_id, image_url, sort_order)
select v.slug, v.name, c.id, v.img, v.n from public.categories c,
  (values ('monofloral', 'Monofloral', '/images/jamun.jpg', 2), ('wild-forest', 'Wild Forest', '/images/sundarban.jpg', 3)) v (slug, name, img, n)
where c.slug = 'honey' on conflict (slug) do nothing;
