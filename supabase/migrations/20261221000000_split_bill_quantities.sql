begin;
create function public.move_bill_quantities(p_session_id uuid,p_request_id uuid,p_from_bill integer,
 p_to_bill integer,p_lines jsonb,p_reason text default '')
returns integer language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_table integer; v_ids uuid[]; v_payload jsonb;
 v_existing public.bill_moves%rowtype; v_count integer; v_target integer; v_items jsonb; picked record; split_line public.order_items%rowtype; moved_done integer;
begin
 if v_user is null or not public.has_permission('bills.split') then
  raise exception 'Bạn không có quyền tách/gộp bill.';
 end if;
 if p_session_id is null or p_request_id is null or p_from_bill is null or p_from_bill not between 1 and 9999
  or p_to_bill is null or p_to_bill not between 0 and 9999 or p_to_bill=p_from_bill then
  raise exception 'Thông tin bill không hợp lệ.';
 end if;
 if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'Danh sách món không hợp lệ.'; end if;
 if jsonb_array_length(p_lines) not between 1 and 500 then raise exception 'Chọn từ 1 đến 500 dòng món.'; end if;
 select array_agg(x.id order by x.id), count(distinct x.id) into v_ids,v_count
 from jsonb_to_recordset(p_lines) x(id uuid);
 if v_count<>jsonb_array_length(p_lines) then raise exception 'Danh sách món trùng hoặc thiếu mã.'; end if;
 if length(btrim(coalesce(p_reason,'')))>500 then raise exception 'Ghi chú tách/gộp tối đa 500 ký tự.'; end if;
 v_payload:=jsonb_build_object('session_id',p_session_id,'from_bill',p_from_bill,'to_bill',p_to_bill,'lines',(select jsonb_agg(value order by value->>'id') from jsonb_array_elements(p_lines)),'reason',btrim(coalesce(p_reason,'')));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
 select * into v_existing from public.bill_moves where request_id=p_request_id;
 if found then
  if v_existing.user_id<>v_user or v_existing.payload is distinct from v_payload then raise exception 'Mã tách/gộp bill đã được sử dụng.'; end if;
  return v_existing.target_bill;
 end if;
 select table_id into v_table from public.table_sessions where id=p_session_id;
 if not found then raise exception 'Phiên bàn không tồn tại hoặc đã đóng.'; end if;
 perform 1 from public.restaurant_tables where id=v_table for update;
 perform 1 from public.table_sessions where id=p_session_id and closed_at is null for update;
 if not found then raise exception 'Phiên bàn không tồn tại hoặc đã đóng.'; end if;
 if not exists(select 1 from public.table_sessions where id=p_session_id and table_id=v_table) then
  raise exception 'Bàn vừa được chuyển. Đồng bộ và kiểm tra lại.';
 end if;
 perform 1 from public.order_items i join public.orders o on o.id=i.order_id
  where o.session_id=p_session_id and i.id=any(v_ids) for update of i;
 select count(*) into v_count from public.order_items i join public.orders o on o.id=i.order_id
  where o.session_id=p_session_id and i.id=any(v_ids) and i.bill_no=p_from_bill and not i.paid and i.cancelled_at is null;
 if v_count<>cardinality(v_ids) then raise exception 'Món hoặc bill đã thay đổi. Đồng bộ và chọn lại.'; end if;
 if p_to_bill=0 then
  select coalesce(max(i.bill_no),0)+1 into v_target from public.order_items i join public.orders o on o.id=i.order_id where o.session_id=p_session_id;
  if v_target>9999 then raise exception 'Không thể tạo thêm bill trong phiên này.'; end if;
 else
  v_target:=p_to_bill;
  if not exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id
   where o.session_id=p_session_id and i.bill_no=v_target and not i.paid and i.cancelled_at is null) then
   raise exception 'Bill đích không còn món chưa thanh toán. Chọn lại bill đích.';
  end if;
 end if;
 select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'qty',x.qty,'price',i.price) order by i.id)
 into v_items from jsonb_to_recordset(p_lines) x(id uuid,qty integer)
 join public.order_items i on i.id=x.id;
 for picked in select * from jsonb_to_recordset(p_lines) x(id uuid,qty integer,expected_qty integer) loop
  select * into strict split_line from public.order_items where id=picked.id;
  if split_line.qty is distinct from picked.expected_qty or picked.qty is null or picked.qty not between 1 and split_line.qty then
   raise exception 'Số lượng món đã thay đổi hoặc không hợp lệ. Đồng bộ và chọn lại.';
  end if;
  if picked.qty=split_line.qty then
   update public.order_items set bill_no=v_target where id=picked.id;
  else
   moved_done:=greatest(0,split_line.drink_done_qty-(split_line.qty-picked.qty));
   -- Move the original ID so a stale source payment fails its expected-ID check.
   update public.order_items set bill_no=v_target,qty=picked.qty,drink_done_qty=moved_done,
    drink_done_at=case when moved_done>0 then drink_done_at end
    where id=picked.id;
   split_line.id:=gen_random_uuid();
   split_line.qty:=split_line.qty-picked.qty;
   split_line.drink_done_qty:=split_line.drink_done_qty-moved_done;
   if split_line.drink_done_qty=0 then split_line.drink_done_at:=null; end if;
   insert into public.order_items overriding user value select split_line.*;
  end if;
 end loop;
 insert into public.bill_moves(request_id,session_id,user_id,payload,target_bill) values(p_request_id,p_session_id,v_user,v_payload,v_target);
 insert into public.audit_log(type,table_no,session_id,user_id,extra)
 values('bill_move',v_table,p_session_id,v_user,jsonb_build_object('from_bill',p_from_bill,'to_bill',v_target,'items',v_items,'reason',btrim(coalesce(p_reason,''))));
 return v_target;
end;
$$;
revoke all on function public.move_bill_quantities(uuid,uuid,integer,integer,jsonb,text) from public,anon;
grant execute on function public.move_bill_quantities(uuid,uuid,integer,integer,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
