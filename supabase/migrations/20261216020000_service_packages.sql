-- Run this entire statement in the Supabase SQL Editor on the existing ArtistOS schema.
-- Install or upgrade package support atomically, preserving purchases and event history.
do $migration$
begin
set local search_path = public;
set local lock_timeout = '5s';

-- Immutable terms are copied at sale. A null item limit means unlimited.
create table if not exists public.service_packages (
 id bigint generated always as identity primary key,
 user_id bigint not null references users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 120),
 description text, price numeric(12,2) not null check(price>=0),
 duration int not null check(duration between 1 and 1000),
 unit text not null check(unit in ('days','weeks','months','years','lifetime')),
 active boolean not null default true,
 items jsonb not null check(jsonb_array_length(items)>0)
);
create table if not exists public.customer_packages (
 id bigint generated always as identity primary key,
 user_id bigint not null references users on delete cascade,
 customer_id bigint not null references customers,
 template_id bigint not null references service_packages,
 terms jsonb not null, price numeric(12,2) not null check(price>=0),
 purchased date not null, starts date, expires date, notes text,
 cancelled boolean not null default false,
 check(starts>=purchased and expires>=starts)
);
create index if not exists customer_packages_user_id_customer_id_idx on customer_packages(user_id,customer_id);
create table if not exists public.package_events (
 id bigint generated always as identity primary key,
 sale bigint not null references customer_packages on delete cascade,
 happened timestamptz not null default now(),
 kind text not null, service_id bigint, booking_id bigint,
 visit date, quantity int not null default 0, amount numeric(12,2) not null default 0,
 method text
);
create index if not exists package_events_sale_service_id_idx on package_events(sale,service_id);
create index if not exists package_events_booking_id_idx on package_events(booking_id) where booking_id is not null;
alter table service_packages enable row level security;
alter table customer_packages enable row level security;
alter table package_events enable row level security;
grant all on service_packages,customer_packages,package_events to service_role;
alter table bookings add column if not exists package_lines jsonb not null default '{}';

create or replace function package_end(d date,t jsonb) returns date language sql immutable as $$
 select case when t->>'unit'<>'lifetime' then (d+((t->>'duration')||' '||(t->>'unit'))::interval)::date end
$$;

-- Serialize all writes to one purchase, including competing bookings and walk-ins.
-- One current allocation per booking, purchase and service. Older release pairs
-- still contribute their original signed quantities and must not be deleted.
create or replace function package_use(u bigint,c bigint,p bigint,s bigint,q int,d date,b bigint,k text)
returns void language plpgsql set search_path=public as $$
declare
  r customer_packages;
  cap int;
  first_day date;
  last_day date;
  previous package_events;
begin
  select * into r from customer_packages where id=p and user_id=u and customer_id=c for update;
  if not found or r.cancelled or d<r.purchased or q is null or q<1 or d is null then
    raise exception 'Invalid package, customer, date or quantity';
  end if;
  select (item->>'qty')::int into cap from jsonb_array_elements(r.terms->'items') item
    where (item->>'id')::bigint=s;
  if not found then raise exception 'Service is not included'; end if;

  if b is not null then
    select * into previous from package_events
      where sale=p and booking_id=b and service_id=s order by id desc limit 1;
    -- A release offsets an older positive entry. Never overwrite that offset.
    if previous.kind='Released' then previous.id:=null; end if;
  end if;
  if cap is not null and cap < q+(
    select coalesce(sum(quantity),0) from package_events
      where sale=p and service_id=s and id is distinct from previous.id
  ) then raise exception 'Insufficient package visits'; end if;

  if r.starts is null then
    select least(d,min(visit)),greatest(d,max(visit)) into first_day,last_day from
      (select visit from package_events where sale=p and id is distinct from previous.id
       group by visit having sum(quantity)>0) a;
    if last_day>package_end(first_day,r.terms) or (k<>'Reserved' and first_day<d) then
      raise exception 'Conflicting first-use dates';
    end if;
    if k<>'Reserved' then
      update customer_packages set starts=d,expires=package_end(d,terms) where id=p;
    end if;
  elsif d<r.starts or d>r.expires then raise exception 'Visit outside package validity';
  end if;

  if previous.id is null then
    insert into package_events(sale,service_id,booking_id,visit,quantity,kind) values(p,s,b,d,q,k);
  elsif (previous.visit,previous.quantity,previous.kind) is distinct from (d,q,k) then
    update package_events set visit=d, quantity=q, kind=k, happened=now() where id=previous.id;
  end if;
end $$;

create or replace function sync_package_booking() returns trigger language plpgsql set search_path=public as $$
declare
  line record;
  sid bigint;
  n int;
  retained jsonb := '{}';
begin
  if tg_op='UPDATE' and (old.package_lines,old.booking_date,old.customer_id,old.user_id)
      is not distinct from (new.package_lines,new.booking_date,new.customer_id,new.user_id)
      and (old.status=new.status or
           (old.status in ('pending','confirmed') and new.status in ('pending','confirmed'))) then
    return new;
  end if;

  if tg_op<>'INSERT' and old.package_lines<>'{}' then
    if tg_op='UPDATE' then
      select coalesce(jsonb_object_agg(key,value->'sale'),'{}') into retained
        from jsonb_each(new.package_lines)
        where new.status<>'cancelled' or (value->>'noShow')::boolean;
      update booking_services bs set unit_price=s.price from services s
        where bs.booking_id=new.id and s.id=bs.service_id
          and old.package_lines ? s.id::text and not (new.package_lines ? s.id::text);
    end if;
    -- Release only removed, reassigned or cancelled services.
    insert into package_events(sale,service_id,booking_id,visit,quantity,kind)
      select sale,service_id,booking_id,visit,-sum(quantity),'Released' from package_events
      where booking_id=old.id and (retained->>service_id::text)::bigint is distinct from sale
      group by sale,service_id,booking_id,visit having sum(quantity)>0;
  end if;
  if tg_op='DELETE' then return old; end if;
  for line in select * from jsonb_each(new.package_lines) order by value->>'sale' loop
    sid:=line.key::bigint;
    n:=(line.value->>'qty')::int;
    if not exists(select from services where id=sid and user_id=new.user_id) then raise exception 'Unknown service'; end if;
    if not exists(select from customer_packages where id=(line.value->>'sale')::bigint and user_id=new.user_id and customer_id=new.customer_id)
    then raise exception 'Invalid package owner'; end if;
    if new.status<>'cancelled' or (line.value->>'noShow')::boolean then
      perform package_use(new.user_id,new.customer_id,(line.value->>'sale')::bigint,sid,n,new.booking_date,new.id,
        case new.status when 'completed' then 'Used' when 'cancelled' then 'No-show' else 'Reserved' end);
    end if;
    insert into booking_services(booking_id,service_id,quantity,unit_price) values(new.id,sid,n,0)
      on conflict(booking_id,service_id) do update set quantity=excluded.quantity,unit_price=0;
  end loop;
  return new;
end $$;
revoke all on function package_use from public,anon,authenticated;

create or replace trigger sync_package_booking after insert or update or delete on bookings for each row execute function sync_package_booking();

create or replace function package_action(u bigint,x jsonb) returns jsonb language plpgsql set search_path=public as $$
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
    duration=(x->>'duration')::int,unit=x->>'unit',items=selected_items where id=i and user_id=u;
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
revoke all on function package_action from public,anon,authenticated;
grant execute on function package_action to service_role;

-- Detail-page service edits must not bypass the booking's package allocation.
create or replace function protect_package_line() returns trigger language plpgsql set search_path=public as $$
declare allocation jsonb;
begin
 select package_lines->(old.service_id::text) into allocation from bookings where id=old.booking_id;
 if allocation is not null and (tg_op='DELETE' or new.quantity<>(allocation->>'qty')::int
   or new.unit_price<>0 or new.service_id<>old.service_id or new.booking_id<>old.booking_id)
 then raise exception 'Edit covered services in the full booking form'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create or replace trigger protect_package_line before update or delete on booking_services
 for each row execute function protect_package_line();

-- A service in a live package must remain available for future bookings.
create or replace function protect_packaged_service() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from service_packages where user_id=old.user_id and active and items @> jsonb_build_array(jsonb_build_object('id',old.id)))
 or exists(select from customer_packages where user_id=old.user_id and not cancelled
   and (expires is null or expires>=(now() at time zone 'Asia/Kolkata')::date)
   and terms->'items' @> jsonb_build_array(jsonb_build_object('id',old.id)))
 then raise exception 'Service belongs to an active package'; end if;
 return old;
end $$;
create or replace trigger protect_packaged_service before delete on services for each row execute function protect_packaged_service();

end;
$migration$;
