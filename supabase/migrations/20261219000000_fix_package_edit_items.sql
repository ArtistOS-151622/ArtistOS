-- Refresh older package_action installations without touching packages or purchase history.
-- CREATE OR REPLACE preserves the existing function permissions.
create or replace function public.package_action(u bigint,x jsonb) returns jsonb language plpgsql set search_path=public as $$
<<pkg>>
declare
 a text:=x->>'action'; i bigint:=(x->>'id')::bigint; t service_packages; r customer_packages;
 c bigint:=(x->>'customer')::bigint; selected_items jsonb; d date:=(x->>'date')::date;
 today date:=(now() at time zone 'Asia/Kolkata')::date; start_day date;
 paid numeric(12,2):=(x->>'amount')::numeric;
begin
 if a='list' then
  return jsonb_build_object(
   'templates',coalesce((select jsonb_agg(t1 order by id desc) from service_packages t1 where user_id=u),'[]'),
   'sales',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('customer',cu.customer_name,'phone',cu.phone,'events',
    coalesce((select jsonb_agg(e order by e.id desc) from package_events e where sale=p.id),'[]')) order by p.id desc)
    from customer_packages p join customers cu on cu.id=p.customer_id where p.user_id=u and (c is null or p.customer_id=c)),'[]'),
   'customers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',customer_name||' · '||phone) order by customer_name)
    from customers where user_id=u and c is null),'[]'));
 elsif a='save' then
  select jsonb_agg(jsonb_build_object('id',s.id,'name',s.service_name,'qty',(v->>'qty')::int,'price',s.price))
   into selected_items from jsonb_array_elements(x->'items') v join services s on s.id=(v->>'id')::bigint and s.user_id=u
   where coalesce((v->>'qty')::int,1)>0;
  if selected_items is null or jsonb_array_length(selected_items)<>jsonb_array_length(x->'items') or
   jsonb_array_length(selected_items)<>(select count(distinct v->>'id') from jsonb_array_elements(selected_items) v)
   then raise exception 'Choose distinct services and positive quantities'; end if;
  if i is null then
   insert into service_packages(user_id,name,description,price,duration,unit,items)
   values(u,x->>'name',x->>'description',(x->>'price')::numeric,(x->>'duration')::int,x->>'unit',selected_items);
  else
   update service_packages set name=x->>'name',description=x->>'description',price=(x->>'price')::numeric,
    duration=(x->>'duration')::int,unit=x->>'unit',items=pkg.selected_items where id=i and user_id=u;
   if not found then raise exception 'Unknown package'; end if;
  end if;
 elsif a='toggle' then
  update service_packages set active=not active where id=i and user_id=u;
 elsif a='sell' then
  select * into t from service_packages where user_id=u and id=i and active for share;
  if not found or d>today or not exists(select from customers where user_id=u and id=c) then raise exception 'Check customer, purchase date and package'; end if;
  start_day:=case x->>'mode' when 'First use' then null when 'Custom' then (x->>'start')::date else d end;
  insert into customer_packages(user_id,customer_id,template_id,terms,price,purchased,starts,expires,notes)
  values(u,c,i,to_jsonb(t),(x->>'price')::numeric,d,start_day,package_end(start_day,to_jsonb(t)),x->>'notes') returning * into r;
  insert into package_events(sale,kind) values(r.id,'Purchased');
 else
  select * into r from customer_packages where user_id=u and id=i for update;
  if not found or r.cancelled then raise exception 'Package unavailable'; end if;
  case a
   when 'redeem' then perform package_use(u,r.customer_id,i,(x->>'service')::bigint,(x->>'qty')::int,today,null,'Quick use');
   when 'extend' then
    if r.expires is null or d<=r.expires or d is null then raise exception 'Choose a later expiry'; end if;
    update customer_packages set expires=d where id=i;
    insert into package_events(sale,kind,visit) values(i,'Extended',d);
   when 'cancel' then
    if exists(select from package_events e join bookings b on b.id=e.booking_id where e.sale=i and b.status in ('pending','confirmed') group by booking_id having sum(quantity)>0)
    then raise exception 'Release outstanding bookings first'; end if;
    update customer_packages set cancelled=true where id=i;
    insert into package_events(sale,kind) values(i,'Cancelled');
   when 'pay' then null;
   else raise exception 'Invalid operation';
  end case;
 end if;
 if a in ('sell','pay') then
  if paid is null or paid<0 or (a='pay' and paid=0) or paid+(select coalesce(sum(amount),0) from package_events where sale=r.id)>r.price
    or coalesce(x->>'method','') not in ('Cash','UPI','Check','Bank Transfer') then raise exception 'Check payment amount and method'; end if;
  if paid>0 then insert into package_events(sale,kind,amount,method) values(r.id,'Payment',paid,x->>'method'); end if;
 end if;
 return '{}';
end $$;
