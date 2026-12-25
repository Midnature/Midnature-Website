-- MIHI's voice: a line from her notebook under each honey's story, and her hello in the chat.
-- Run after launch-content.sql. Safe to run again: a story that already has a note, or a hello you have rewritten, is left alone.
update public.products p set description = p.description || E'\n\nFrom MIHI''s notebook: ' || v.note
from (values
  ('kashmiri-acacia-raw-honey', '“I held the jar up to the window, and the morning came straight through it.”'),
  ('sundarban-wild-forest-honey', '“The river went out, and the trees stood on their roots and waited. So I waited too.”'),
  ('jamun-monofloral-raw-honey', '“Everyone looks down for the fruit. Come a little earlier and look up. The whole tree is humming.”'),
  ('sidr-reserve-raw-honey', '“I turned the spoon over and began to count. The honey was in no hurry, so I stopped counting.”')
) v (slug, note)
where p.slug = v.slug and p.description is not null and p.description not ilike '%From MIHI%notebook:%';

update public.chat_settings set welcome = E'Hello, I''m MIHI, MIDNATURE''s little nature explorer and automated shopping assistant.\n\n“The world is full of little wonders. I just happen to notice them.”\n\nTell me what you like, and we''ll find something wonderful together.'
where welcome like 'Hello, I''m MIHI, MIDNATURE''s automated shopping assistant.%I''ll help you find your honey.';
