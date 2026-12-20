begin;
set local lock_timeout='5s';
create table public.quick_note_settings(
 singleton boolean primary key default true check(singleton),
 food text[] not null default array['Không hành','Không cay','Ít bún','Nhiều bún','Không huyết','Nước riêng'],
 drinks text[] not null default array['Ít đá','Không đá','Đá riêng','Ít đường','Không đường'],
 revision integer not null default 0
);
alter table public.quick_note_settings enable row level security;
revoke all on public.quick_note_settings from public,anon,authenticated;
insert into public.quick_note_settings default values;

create function public.save_quick_notes(p_food text[],p_drinks text[],p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 choices text[];
begin
 perform 1 from public.profiles where id=auth.uid() and role in ('admin','admin_phu')
  and is_active and not must_change_password and public.staff_session_current() for share;
 if not found then raise exception 'Cần quyền Admin.' using errcode='42501';end if;
 for choices in select p_food union all select p_drinks loop
  if choices is null or array_ndims(choices)>1 or cardinality(choices)>20
   or exists(select 1 from unnest(choices) t where t is null or t<>btrim(t)
      or length(t) not between 1 and 60 or t ~ '[,[:cntrl:]]')
   or (select count(distinct lower(t)) from unnest(choices) t)<>cardinality(choices)
  then raise exception 'Danh sách ghi chú không hợp lệ.' using errcode='22023';end if;
 end loop;
 update public.quick_note_settings q set food=p_food,drinks=p_drinks,revision=revision+1
 where singleton and revision=p_revision returning to_jsonb(q)-'singleton' into result;
 if not found then raise exception 'Ghi chú đã thay đổi.' using errcode='40001';end if;
 return result;
end;
$$;
revoke all on function public.save_quick_notes(text[],text[],integer) from public,anon;
grant execute on function public.save_quick_notes(text[],text[],integer) to authenticated;

do $patch$
declare
 definition text:=pg_get_functiondef('public.get_my_access()'::regprocedure);
 marker text:='''table_announcement'', case';
begin
 if position(marker in definition)=0 then raise exception 'Unexpected get_my_access';end if;
 execute replace(definition,marker,$field$
    'quick_notes',case when p.is_active and not p.must_change_password and (select public.staff_session_current())
      then (select to_jsonb(q)-'singleton' from public.quick_note_settings q where q.singleton) end,
    'table_announcement', case$field$);
end;
$patch$;
notify pgrst,'reload schema';
commit;
