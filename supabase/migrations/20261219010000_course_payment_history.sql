-- Existing paid balances have no known installment dates. Preserve them separately.
begin;
alter table public.course_students add column if not exists payment_history jsonb not null default '[]';
create or replace function public.track_course_payments() returns trigger
language plpgsql set search_path = public as $$
declare
  previous numeric := 0;
begin
  new.payment_history := '[]'::jsonb;
  if tg_op = 'UPDATE' then
    previous := old.paid_fee;
    new.payment_history := old.payment_history;
  end if;
  if new.paid_fee <> previous then
    new.payment_history := new.payment_history || jsonb_build_array(
      jsonb_build_object('at', now(), 'amount', new.paid_fee - previous)
    );
  end if;
  return new;
end $$;
create or replace trigger track_course_payments
before insert or update of paid_fee, payment_history on public.course_students
for each row execute function public.track_course_payments();
commit;
