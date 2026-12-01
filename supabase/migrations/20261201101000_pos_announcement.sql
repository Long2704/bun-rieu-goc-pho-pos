begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';

create table public.pos_announcement (
  singleton boolean primary key default true check (singleton),
  message text not null default '' check (char_length(message) <= 240),
  enabled boolean not null default false,
  revision integer not null default 0,
  check (not enabled or message ~ '[^[:space:]]')
);
alter table public.pos_announcement enable row level security;
revoke all on public.pos_announcement from public, anon, authenticated;
insert into public.pos_announcement default values;

create function public.save_pos_announcement(p_message text, p_enabled boolean, p_expected_revision integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  next_message text := regexp_replace(p_message, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  saved public.pos_announcement;
begin
  if public.current_staff_role() is null then
    raise exception using errcode = '42501', message = 'Chỉ Admin và Thu ngân được quản lý thông báo.';
  end if;
  perform 1 from public.profiles
  where id = auth.uid() and role in ('admin', 'thu_ngan') and is_active and not must_change_password
  for share;
  if not found then
    raise exception using errcode = '42501', message = 'Chỉ Admin và Thu ngân được quản lý thông báo.';
  end if;

  if next_message is null or char_length(next_message) > 240 or p_enabled is null
     or (p_enabled and next_message = '') or p_expected_revision is null or p_expected_revision < 0 then
    raise exception using errcode = '22023', message = 'Nội dung hoặc trạng thái thông báo không hợp lệ.';
  end if;

  update public.pos_announcement
  set message = next_message, enabled = p_enabled, revision = revision + 1
  where singleton and revision = p_expected_revision
  returning * into saved;
  if not found then
    raise exception using errcode = '40001', message = 'Thông báo đã được cập nhật trên thiết bị khác.';
  end if;

  return jsonb_build_object('enabled', saved.enabled, 'revision', saved.revision, 'message', saved.message);
end;
$$;

revoke all on function public.save_pos_announcement(text, boolean, integer) from public, anon, authenticated;
grant execute on function public.save_pos_announcement(text, boolean, integer) to authenticated;

CREATE OR REPLACE FUNCTION public.get_my_access()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('dashboard_aggregates',true,'catalog_versions',true,'live_snapshot',true,'saved_menu_selections',true,'linked_tables',true,
    'data_epoch',(select data_epoch from public.pos_runtime_settings where id),'name', p.name, 'actual_role', p.role, 'role', case when p.role in ('admin','admin_phu') then 'chu' else p.role end, 'is_active', p.is_active and (select public.staff_session_current()),
    'session_invalid',not (select public.staff_session_current()),
    'must_change_password', p.must_change_password,
    -- Delivered with the existing access refresh. Only editors receive hidden drafts.
    'table_announcement', case when p.is_active and not p.must_change_password and (select public.staff_session_current()) then (
      select jsonb_build_object(
        'enabled', a.enabled,
        'revision', a.revision,
        'message', case when a.enabled or p.role in ('admin', 'thu_ngan') then a.message else '' end
      )
      from public.pos_announcement a where a.singleton
    ) end,
    'permissions', (
      select coalesce(jsonb_agg(permission), '[]'::jsonb)
      from unnest(array[
        'orders.read', 'orders.create', 'orders.cancel',
        'payments.collect', 'payments.discount', 'kitchen.complete', 'kitchen_images.read', 'kitchen_images.upload',
        'tables.transfer', 'tables.cancel', 'bills.split', 'menu.manage', 'tables.manage',
        'reports.read', 'reports.operations', 'audit.read', 'employees.manage', 'settings.manage',
        'receipts.read_own', 'receipts.read_all'
      ]::text[]) as permission
      where public.has_permission(permission)
    )
  )
  from public.profiles p where p.id = (select auth.uid());
$function$;
notify pgrst, 'reload schema';
commit;
