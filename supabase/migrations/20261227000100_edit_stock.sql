-- MIDNATURE: stock can be corrected while editing a product. It goes through the same function as the Inventory page,
-- so every change is in the stock history. The page sends the difference, not the total, so a sale made meanwhile isn't lost.
do $patch$
declare d text; a text;
begin
  d := pg_get_functiondef('public.admin_save_product(jsonb)'::regprocedure);
  a := 'update public.inventory set low_stock_at = coalesce((v ->> ''low_stock_at'')::integer, 5) where variant_id = vid;';
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'admin_save_product is not as expected'; end if;
  execute replace(d, a, a || '
    if coalesce((v ->> ''stock_change'')::integer, 0) <> 0 then
      perform public.admin_adjust_stock(vid, ''correction'', (v ->> ''stock_change'')::integer, ''Changed on the product page'');
    end if;');
end $patch$;
