-- Messages sent from the landing page "Contact us" form, read in /admin/contacts.
create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) between 1 and 100),
  phone text not null,
  email text,
  message text not null check (length(trim(message)) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_status_created_at_idx
  on public.contact_messages (status, created_at desc);
