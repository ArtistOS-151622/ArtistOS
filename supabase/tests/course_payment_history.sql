-- Run in an empty disposable database.
\set ON_ERROR_STOP on
create table public.course_students(id int primary key, paid_fee numeric(10,2) not null);
insert into public.course_students values (1, 200);
\ir ../migrations/20261219010000_course_payment_history.sql
update public.course_students set paid_fee=250.25 where id=1;
update public.course_students set paid_fee=250.25 where id=1;
update public.course_students set paid_fee=240.25 where id=1;
insert into public.course_students(id,paid_fee) values (2,0),(3,350);
do $$
begin
  assert (select jsonb_array_length(payment_history)=2
    and (payment_history->0->>'amount')::numeric=50.25
    and (payment_history->1->>'amount')::numeric=-10
    and paid_fee=240.25 from public.course_students where id=1);
  assert (select payment_history='[]'::jsonb from public.course_students where id=2);
  assert (select (payment_history->0->>'amount')::numeric=350 from public.course_students where id=3);
end $$;
