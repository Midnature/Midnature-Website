-- MIDNATURE: every email goes out once, and one that fails is tried again.
-- Only adds. No order, stock, price or permission that exists is changed.

alter table public.email_log
  add column dedupe_key text unique,         -- what the email is about, such as order:<id>:shipped. Empty: may be sent again
  add column order_id uuid references public.orders (id) on delete set null,
  add column provider_id text,               -- Resend's number for it
  add column attempts integer not null default 1,
  add column delivery text check (delivery in ('delivered', 'delayed', 'bounced', 'complained', 'failed')), -- told by Resend later
  drop constraint email_log_status_check,
  add constraint email_log_status_check check (status in ('sending', 'sent', 'failed'));
create index email_log_order_idx on public.email_log (order_id) where order_id is not null;
create index email_log_provider_idx on public.email_log (provider_id) where provider_id is not null;

-- Writes emails down before they are sent and says which may go: not one that was sent, or that is being sent now.
-- A failed one may be tried again, up to six times.
create function public.claim_emails(p_mails jsonb) returns table (n integer, id bigint)
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select * from jsonb_to_recordset(p_mails) as x (n integer, key text, kind text, recipient text, subject text, order_id uuid) order by x.key nulls last, x.n loop
    n := m.n; id := null;
    insert into public.email_log as l (dedupe_key, kind, recipient, subject, order_id, status) values (m.key, m.kind, m.recipient, m.subject, m.order_id, 'sending')
    on conflict (dedupe_key) do update set status = 'sending', at = now(), attempts = l.attempts + 1, detail = null, recipient = excluded.recipient, subject = excluded.subject
      where l.attempts < 6 and (l.status = 'failed' or (l.status = 'sending' and l.at < now() - interval '10 minutes'))
    returning l.id into id;
    if id is not null then return next; end if;
  end loop;
end $$;

create function public.finish_emails(p_done jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.email_log l set status = d.status, detail = d.detail, provider_id = coalesce(d.provider_id, l.provider_id)
  from jsonb_to_recordset(p_done) as d (id bigint, status text, detail text, provider_id text) where l.id = d.id;
$$;

-- Order emails of the last three days that failed or never started, for the nightly job.
create function public.emails_owed(p_limit integer) returns setof text
language sql stable security definer set search_path = '' as $$
  select k from (
    select dedupe_key as k, at from public.email_log
    where dedupe_key ~ '^(order|refund):' and attempts < 6 and at > now() - interval '3 days'
      and (status = 'failed' or (status = 'sending' and at < now() - interval '10 minutes'))
    union all
    select 'order:' || o.id || ':confirmed', o.confirmed_at from public.orders o
    where o.confirmed_at between now() - interval '3 days' and now() - interval '15 minutes' and (o.payment_status = 'paid' or o.payment_method = 'cod')
      and o.status not in ('cancelled', 'expired', 'returned') and not exists (select 1 from public.email_log l where l.dedupe_key = 'order:' || o.id || ':confirmed')
  ) x order by at limit p_limit;
$$;

revoke all on function public.claim_emails(jsonb), public.finish_emails(jsonb), public.emails_owed(integer) from public, anon, authenticated;
grant execute on function public.claim_emails(jsonb), public.finish_emails(jsonb), public.emails_owed(integer) to service_role;
