-- Persist the optional per-line override in the original insert. NULL keeps the table default.
do $migration$
declare
  target regprocedure;
  original text;
  patched text;
begin
  foreach target in array array['public.submit_order(integer,uuid,jsonb)'::regprocedure,
                                'public.save_menu_selection(integer,uuid,jsonb)'::regprocedure]
  loop
    original := pg_get_functiondef(target);
    patched := replace(original,'note text, expected_price integer)','note text, expected_price integer, is_takeaway boolean)');
    patched := replace(patched,'category, note, bill_no)','category, note, bill_no, is_takeaway)');
    patched := replace(patched,'coalesce(v_item.note, ''''), v_bill_no);','coalesce(v_item.note, ''''), v_bill_no, v_item.is_takeaway);');
    if patched not like '%expected_price integer, is_takeaway boolean)%'
      or patched not like '%bill_no, is_takeaway)%'
      or patched not like '%v_bill_no, v_item.is_takeaway);%' then
      raise exception 'Unexpected insert structure in %', target;
    end if;
    execute patched;
  end loop;
end
$migration$;
