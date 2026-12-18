-- Run with psql against a disposable database with the schema migrations applied.
\set ON_ERROR_STOP on
begin;

insert into public.users (id, phone, password, artist_name, studio_name, address) values
  (-100, '+919000000100', repeat('x', 64), 'Course owner', 'Test studio', 'Test address'),
  (-101, '+919000000101', repeat('x', 64), 'Another owner', 'Another studio', 'Test address');
insert into public.courses (id, user_id, name, duration, fee, max_students) values
  (-100, -100, 'First course', '1 week', 500, 1),
  (-101, -100, 'Second course', '2 weeks', 1000, null);
insert into public.customers (id, user_id, customer_name, phone, address)
  values (-100, -100, 'Booking client', '+919000000102', 'Test address');

set local role service_role;

do $$
declare
  first_code uuid;
  second_code uuid;
  first_inquiry bigint;
  next_inquiry bigint;
  second_inquiry bigint;
  applicant jsonb := '{"customer_name":"Test Student","phone":"+919123456789","address":"Student address","email":"student@example.test"}';
  next_applicant jsonb := '{"customer_name":"Next Student","phone":"+919123456780","address":"Student address"}';
begin
  select inquiry_form_code into first_code from public.courses where id = -100;
  select inquiry_form_code into second_code from public.courses where id = -101;
  assert first_code <> second_code;

  first_inquiry := public.submit_course_inquiry(first_code, applicant, 'Question about the batch');
  next_inquiry := public.submit_course_inquiry(first_code, next_applicant, null);
  second_inquiry := public.submit_course_inquiry(second_code, applicant, null);
  assert (select i.status = 'new' and i.applicant->>'phone' = '+919123456789'
    from public.inquiries i where i.id = first_inquiry);
  assert (select course_id = -101 from public.inquiries where id = second_inquiry);
  assert not exists (select 1 from public.course_students where user_id = -100);

  begin
    perform public.submit_course_inquiry(first_code, applicant, null);
    raise exception 'Duplicate pending inquiry was accepted';
  exception when sqlstate 'PT409' then null;
  end;

  begin
    perform public.enroll_course_inquiry(-101, first_inquiry, current_date, 500, 0);
    raise exception 'Another owner could confirm this application';
  exception when sqlstate 'PT404' then null;
  end;

  perform public.enroll_course_inquiry(-100, first_inquiry, current_date, 500, 0);
  perform public.enroll_course_inquiry(-100, first_inquiry, current_date, 500, 0);
  assert (select count(*) = 1 from public.course_students where course_id = -100);
  assert (select i.status = 'enrolled' and s.phone = '+919123456789' and s.total_fee = 500
    and s.paid_fee = 0 and s.notes = 'Question about the batch'
    from public.inquiries i join public.course_students s on s.id = i.student_id where i.id = first_inquiry);
  assert not exists (select 1 from public.bookings where user_id = -100);

  begin
    perform public.submit_course_inquiry(first_code, next_applicant, null);
    raise exception 'Full course accepted an application';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'This course is currently full.';
  end;
  begin
    perform public.enroll_course_inquiry(-100, next_inquiry, current_date, 500, 0);
    raise exception 'Full course accepted an enrollment';
  exception when sqlstate 'PT409' then
    assert sqlerrm = 'This course is currently full.';
  end;
  assert (select status = 'new' and student_id is null from public.inquiries where id = next_inquiry);

  update public.courses set max_students = 3 where id = -100;
  assert (select inquiry_form_code = first_code from public.courses where id = -100);
  perform public.enroll_course_inquiry(-100, next_inquiry, current_date, 500, 0);
  perform public.submit_course_inquiry(first_code, jsonb_set(next_applicant, '{phone}', '"+919123456781"'), null);
  assert (select count(*) = 2 from public.course_students where course_id = -100);

  update public.courses set is_active = false where id = -101;
  begin
    perform public.submit_course_inquiry(second_code, next_applicant, null);
    raise exception 'Inactive course accepted an application';
  exception when sqlstate 'PT403' then null;
  end;
  delete from public.courses where id = -101;
  assert (select course_id is null and course_name = 'Second course' from public.inquiries where id = second_inquiry);
end;
$$;

set local role anon;

insert into public.inquiries (user_id, customer_id, booking_address, booking_date, start_time, end_time)
  values (-100, -100, 'Event venue', current_date, '10:00', '11:00');

do $$
begin
  assert (select count(*) = 1 from public.inquiries where user_id = -100);
  assert (select booking_address = 'Event venue' and status = 'new'
    from public.inquiries where user_id = -100);
  assert not has_function_privilege('public.submit_course_inquiry(uuid, jsonb, text)', 'execute');
  assert not has_function_privilege('public.enroll_course_inquiry(bigint, bigint, date, numeric, numeric)', 'execute');
end;
$$;

rollback;
