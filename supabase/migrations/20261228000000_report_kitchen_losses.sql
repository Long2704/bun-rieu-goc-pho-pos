set local lock_timeout='3s';
create or replace function public.admin_dashboard_window(p_from_local timestamp,p_to_local timestamp,p_bands jsonb,p_kind text,p_table integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_current jsonb;v_previous jsonb;v_previous_from timestamp;v_cutoff timestamptz:=statement_timestamp();v_options jsonb;v_ops jsonb;v_until timestamptz;
 v_start timestamptz:=p_from_local at time zone 'Asia/Ho_Chi_Minh';
 v_end timestamptz:=(p_to_local+interval '1 second') at time zone 'Asia/Ho_Chi_Minh';
begin
 v_current:=public.admin_dashboard_period(p_from_local,p_to_local,p_bands,p_kind,p_table,v_cutoff);
 v_previous_from:=p_from_local-(p_to_local+interval '1 second'-p_from_local);
 v_previous:=public.admin_dashboard_period(v_previous_from,p_from_local-interval '1 second',p_bands,p_kind,p_table,v_cutoff);
 with named as (
  select b.id,b.table_no,b.paid_at,nullif(regexp_replace(b.service_label,'^[[:space:]                 　﻿]+|[[:space:]                 　﻿]+$','','g'),'') original_label,coalesce(nullif(regexp_replace(b.service_label,'^[[:space:]                 　﻿]+|[[:space:]                 　﻿]+$','','g'),''),case when b.table_no<0 then 'Mang về #'||(-b.table_no)::text else 'Bàn '||b.table_no::text end) name
  from public.bills b where b.paid_at>=v_previous_from at time zone 'Asia/Ho_Chi_Minh' and b.paid_at<(p_to_local+interval '1 second') at time zone 'Asia/Ho_Chi_Minh' and b.paid_at<=v_cutoff
 ), kinds as (select table_no,array_agg(distinct case when regexp_replace(translate(lower(name),'àáâãäåçèéêëìíîïñòóôõöùúûüýÿāăąćĉċčďēĕėęěĝğġģĥĩīĭįĵķĺļľńņňōŏőŕŗřśŝşšţťũūŭůűųŵŷźżžơưǎǐǒǔǖǘǚǜǟǡǧǩǫǭǰǵǹǻȁȃȅȇȉȋȍȏȑȓȕȗșțȟȧȩȫȭȯȱȳḁḃḅḇḉḋḍḏḑḓḕḗḙḛḝḟḡḣḥḧḩḫḭḯḱḳḵḷḹḻḽḿṁṃṅṇṉṋṍṏṑṓṕṗṙṛṝṟṡṣṥṧṩṫṭṯṱṳṵṷṹṻṽṿẁẃẅẇẉẋẍẏẑẓẕẖẗẘẙạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ','aaaaaaceeeeiiiinooooouuuuyyaaaccccdeeeeegggghiiiijklllnnnooorrrssssttuuuuuuwyzzzouaiouuuuuaagkoojgnaaaeeiioorruusthaeooooyabbbcdddddeeeeefghhhhhiikkkllllmmmnnnnoooopprrrrsssssttttuuuuuvvwwwwwxxyzzzhtwyaaaaaaaaaaaaeeeeeeeeiioooooooooooouuuuuuuyyyy'),'[̀-ͯ]','','g') ~ '^mang[[:space:]                 　﻿]+ve([^a-z0-9_]|$)' then 'takeaway' else 'dine' end) kinds from named group by table_no),
 labels as (select distinct on(table_no) table_no,original_label from named where original_label is not null order by table_no,paid_at desc,id desc),
 latest as (select distinct on(n.table_no) n.table_no table_id,coalesce(l.original_label,n.name) name,l.original_label is not null has_label from named n left join labels l on l.table_no=n.table_no order by n.table_no,n.paid_at desc,n.id desc)
 select coalesce(jsonb_agg(to_jsonb(l)||jsonb_build_object('kinds',k.kinds) order by l.table_id),'[]') into v_options from latest l join kinds k on k.table_no=l.table_id;
 -- Additional aggregates stay inside the existing authorised, RLS-scoped read.
 if p_kind='all' and p_table is null then
  with events as materialized (
   select a.type,a.user_id,a.extra,a.created_at
   from public.audit_log a
   where a.created_at>=v_start and a.created_at<v_end and a.created_at<=v_cutoff
    and a.type in ('cancel_item','cancel_table','order_created','kitchen_done')
  ), lines as (
   select e.user_id,(e.created_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
    case when coalesce(x->>'item_id',x->>'id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then coalesce(x->>'item_id',x->>'id')::uuid end as item_id,x->>'name' item,(x->>'qty')::bigint qty,(x->>'price')::bigint price
   from events e cross join lateral jsonb_array_elements(case
    when e.type='cancel_item' then jsonb_build_array(e.extra)
    when e.type='cancel_table' and jsonb_typeof(e.extra->'items')='array' then e.extra->'items'
    else '[]'::jsonb end) x
  ), kitchen_losses as (
   -- Cancellation can also set done_at=now(). Only earlier completion counts.
   select l.day,l.item,sum(l.qty) as qty,
    coalesce(not o.is_draft and o.done_at<i.cancelled_at and o.done_at>o.created_at
      and i.category<>'do_uong',false) as prepared
   from lines l
   left join public.order_items i on i.id=l.item_id
   left join public.orders o on o.id=i.order_id
   where l.qty>0 and l.item is not null
   group by 1,2,4
  ), cancelled as (
   select item,sum(qty) qty,sum(qty*price) amount from lines group by item
  ), activity as (
   select e.user_id,count(*) filter(where e.type='order_created') placed,
    count(*) filter(where e.type='kitchen_done') completed,
    count(*) filter(where e.type in ('cancel_item','cancel_table')) cancellations
   from events e group by e.user_id
  ), payments as (
   select b.cashier_id user_id,count(*) invoices,sum(b.total) amount
   from public.bills b where b.paid_at>=v_start and b.paid_at<v_end and b.paid_at<=v_cutoff group by b.cashier_id
  ), staff as (
   select coalesce(p.name,'Nhân viên cũ') name,coalesce(a.placed,0) placed,coalesce(a.completed,0) completed,
    coalesce(a.cancellations,0) cancellations,coalesce(b.invoices,0) invoices,coalesce(b.amount,0) amount
   from activity a full join payments b using(user_id)
   left join public.profiles p on p.id=coalesce(a.user_id,b.user_id)
  ), timing as (
   select extract(epoch from e.created_at-o.created_at) seconds from events e
    join public.orders o on o.id=(e.extra->>'order_id')::uuid
    where e.type='kitchen_done' and e.created_at>=o.created_at and o.bill_transfer_origin is null
  )
  select jsonb_build_object(
   'staff',coalesce((select jsonb_agg(to_jsonb(s) order by amount desc,name) from staff s),'[]'),
   'kitchen_losses',coalesce((select jsonb_agg(to_jsonb(k)) from kitchen_losses k),'[]'::jsonb),
   'items',coalesce((select jsonb_agg(to_jsonb(c) order by amount desc,item) from cancelled c),'[]'),
   'single',(select count(*) from events where type='cancel_item'),
   'tables',(select count(*) from events where type='cancel_table'),
   'missing',(select count(*) from lines where price is null or qty is null)
    +(select count(*) from events where type='cancel_table' and coalesce(jsonb_typeof(extra->'items'),'')<>'array'),
   'timed',(select count(*) from timing),'seconds',(select round(avg(seconds)) from timing),
   'slow',(select count(*) from timing where seconds>900)
  ) into v_ops;
  if p_from_local::date=p_to_local::date and v_start<=v_cutoff then
   v_until:=least(v_cutoff,v_end);
   v_ops:=v_ops||jsonb_build_object('until',v_until,'prior',(
    select coalesce(sum(b.total),0) from public.bills b
     where b.paid_at>=v_start-interval '24 hours' and b.paid_at<v_until-interval '24 hours'));
  end if;
 end if;
 return jsonb_build_object('operations',v_ops,'version',1,'kind',p_kind,'table_id',p_table,'current',v_current,'previous',v_previous,'table_options',v_options);
end;$$;
