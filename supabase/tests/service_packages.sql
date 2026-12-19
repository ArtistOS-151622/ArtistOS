-- Run with psql in an empty disposable database with the Supabase roles.
\set ON_ERROR_STOP on
begin;
create table users(id bigint primary key);
create table customers(id bigint primary key,user_id bigint,customer_name text,phone text);
create table services(id bigint primary key,user_id bigint,service_name text,price numeric);
create table bookings(id bigint primary key,user_id bigint,customer_id bigint,booking_date date,status text);
create table booking_services(booking_id bigint references bookings on delete cascade,service_id bigint,quantity int,unit_price numeric,primary key(booking_id,service_id));
\ir ../migrations/20261216020000_service_packages.sql
insert into users values(1);
insert into services values(1,1,'Haircut',500);
insert into customers values(1,1,'Test','123');
select package_action(1,'{"action":"save","price":1500,"duration":6,"unit":"months","name":"Test","items":[{"id":1,"qty":4}]}');
select package_action(1,jsonb_build_object('action','sell','id',(select max(id) from service_packages),'amount',500,'price',1500,'method','UPI','customer',1,'date','2025-01-31'));
select package_action(1,'{"action":"list"}')->'sales'->0->>'expires';
-- Simulate the old confirmation trigger, then rerun the combined migration.
insert into bookings values (476,1,1,'2025-02-12','pending','{"1":{"sale":1,"qty":1}}');
update bookings set status='confirmed' where id=476;
insert into package_events(sale,service_id,booking_id,visit,quantity,kind) values
  (1,1,476,'2025-02-12',-1,'Released'), (1,1,476,'2025-02-12',1,'Reserved');
\ir ../migrations/20261216020000_service_packages.sql
update bookings set status='completed' where id=476;
do $$ begin
  assert (select count(*)=3 and sum(quantity)=1 from package_events where booking_id=476);
  assert (select kind='Used' from package_events where booking_id=476 order by id desc limit 1);
end $$;
delete from bookings where id=476;
insert into bookings values (1,1,1,'2025-03-01','pending',jsonb_build_object('1',jsonb_build_object('qty',1,'sale',(select max(id) from customer_packages))));
do $$ declare original bigint;
begin
  select id into strict original from package_events where booking_id=1 and kind='Reserved';
  update bookings set status='confirmed';
  assert (select count(*)=1 and max(id)=original and max(kind)='Reserved' from package_events where booking_id=1);
  update bookings set status='completed';
  assert (select count(*)=1 and max(id)=original and max(kind)='Used' from package_events where booking_id=1);
  update bookings set package_lines='{"1":{"sale":1,"qty":4}}';
  assert (select count(*)=1 and sum(quantity)=4 from package_events where booking_id=1);
  update bookings set package_lines='{"1":{"sale":1,"qty":1}}';
end $$;
do $$ begin
 assert (select sum(quantity)=1 from package_events);
 assert (select unit_price=0 from booking_services);
 begin
 perform package_use(1,1,(select max(id) from customer_packages),1,4,'2025-05-01',null,'Quick use');
 raise exception 'Overdraft allowed';
 exception when raise_exception then if sqlerrm<>'Insufficient package visits' then raise; end if; end;
end $$;
update bookings set status='cancelled';
do $$ begin assert (select sum(quantity)=0 from package_events); end $$;
update bookings set status='confirmed';
do $$ begin
 begin
  update booking_services set quantity=2;
  raise exception 'Direct quantity change allowed';
 exception when raise_exception then if sqlerrm not like 'Edit covered%' then raise; end if; end;
 begin
  update bookings set booking_date='2025-08-01';
  raise exception 'Expired booking allowed';
 exception when raise_exception then if sqlerrm not like 'Visit outside%' then raise; end if; end;
 begin
  update bookings set customer_id=2;
  raise exception 'Cross-customer use allowed';
 exception when raise_exception then if sqlerrm<>'Invalid package owner' then raise; end if; end;
 assert (select expires='2025-07-31' from customer_packages);
 assert (select sum(amount)=500 from package_events);
end $$;
delete from bookings;
do $$ begin assert (select sum(quantity)=0 from package_events); end $$;
select package_action(1,'{"action":"pay","id":1,"amount":1000,"method":"Cash"}');
\ir ../migrations/20261219000000_fix_package_edit_items.sql
select package_action(1,'{"action":"save","id":1,"price":2500,"duration":1,"unit":"years","name":"New","items":[{"id":1,"qty":null}]}');
select package_action(1,'{"action":"sell","mode":"First use","id":1,"price":2500,"date":"2025-01-01","amount":0,"method":"Cash","customer":1}');
select package_action(1,'{"action":"redeem","id":2,"service":1,"qty":100}');
do $$ begin
 assert (select sum(amount)=1500 from package_events where sale=1);
 assert (select name='New' and price=2500 and items->0->'qty'='null'::jsonb from service_packages where id=1);
 assert (select terms->>'name'='Test' and terms->'items'->0->>'qty'='4' from customer_packages where id=1);
 assert (select starts=(now() at time zone 'Asia/Kolkata')::date and expires=(starts+interval '1 year')::date from customer_packages where id=2);
 assert (select sum(quantity)=100 from package_events where sale=2);
 assert package_action(2,'{"action":"list"}')->'sales'='[]'::jsonb;
end $$;
-- Completion must still activate first-use validity.
select package_action(1,'{"action":"sell","mode":"First use","id":1,"price":2500,"date":"2025-01-01","amount":0,"method":"Cash","customer":1}');
insert into bookings values(2,1,1,'2025-05-01','pending','{"1":{"sale":3,"qty":1}}');
update bookings set status='confirmed' where id=2;
do $$ begin assert (select starts is null from customer_packages where id=3); end $$;
update bookings set status='completed' where id=2;
do $$ begin
  assert (select count(*)=1 and max(kind)='Used' from package_events where booking_id=2);
  assert (select starts='2025-05-01' and expires='2026-05-01' from customer_packages where id=3);
end $$;
rollback;
