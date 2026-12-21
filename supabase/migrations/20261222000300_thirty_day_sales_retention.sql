-- Only move the eligibility boundary. Preserve the existing job, roles and pause state.
do $migration$
declare
 status_fn text:=pg_get_functiondef('public.get_sales_retention_status()'::regprocedure);
 cutoff_fn text:=pg_get_functiondef('public.sales_retention_cutoff()'::regprocedure);
begin
 if position('''calendar_days''' in status_fn)=0
    or position('''retention_days'',7,' in status_fn)=0
    or position('interval ''6 days''' in cutoff_fn)=0 then
  raise exception 'Unexpected sales retention policy';
 end if;
 execute replace(cutoff_fn,'interval ''6 days''','interval ''29 days''');
 execute replace(status_fn,'''retention_days'',7,','''retention_days'',30,');
 if public.sales_retention_cutoff() is distinct from
   ((statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date-29)::timestamp at time zone 'Asia/Ho_Chi_Minh' then
  raise exception 'Incorrect retention cutoff';
 end if;
end;
$migration$;
