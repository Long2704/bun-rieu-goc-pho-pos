begin;
set local lock_timeout='3s';
-- A stale expected revision cannot succeed by retrying the same transaction.
do $patch$
declare
 target regprocedure;
 definition text;
begin
 foreach target in array array[
  'public.save_pos_announcement(text,boolean,integer)'::regprocedure,
  'public.save_quick_notes(text[],text[],integer)'::regprocedure
 ] loop
  definition:=pg_get_functiondef(target);
  if position('''40001''' in definition)=0 then
   raise exception 'Unexpected revision check in %',target;
  end if;
  execute replace(definition,'''40001''','''PT409''');
 end loop;
end;
$patch$;
commit;
