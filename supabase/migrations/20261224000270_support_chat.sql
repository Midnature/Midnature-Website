-- MIDNATURE: the shopping assistant, live chat and support tickets.
-- Customers never touch these tables. The website's server reads and writes them with its secret key;
-- admins see them through row level security.

create table public.ai_settings (
  id boolean primary key default true check (id),
  chat_enabled boolean not null default true, -- the chat window itself
  ai_enabled boolean not null default true, -- off = quick buttons, order tracking and people only
  welcome text not null default E'Namaste! Welcome to MIDNATURE.\n\nI''m your AI shopping assistant. I can help you discover our products, find the right option, explore offers or track an existing order.\n\nHow can I help you today?',
  instructions text not null default '' check (length(instructions) <= 6000),
  business_info text not null default '' check (length(business_info) <= 8000),
  human_enabled boolean not null default true,
  -- {"mon": ["10:00", "18:00"], ...}. A missing day is closed. Empty = hours not decided.
  hours jsonb not null default '{}',
  reply_note text check (length(reply_note) <= 200), -- "We usually reply within a day"
  daily_limit integer not null default 800 check (daily_limit between 0 and 100000), -- AI replies a day, to cap the bill
  updated_at timestamptz not null default now()
);
insert into public.ai_settings default values;
create trigger touch before update on public.ai_settings for each row execute function private.touch();

create table public.chat_faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (length(question) between 3 and 300),
  answer text not null check (length(answer) between 2 and 2000),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique, -- the browser holds the token, we hold only its fingerprint
  user_id uuid references auth.users (id) on delete set null,
  name text,
  email text,
  phone text,
  status text not null default 'ai' check (status in ('ai', 'waiting', 'human', 'resolved')),
  assigned_to uuid references public.admin_users (user_id) on delete set null,
  started_on text, -- page the chat began on
  customer_seen_at timestamptz not null default now(),
  admin_seen_at timestamptz,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index chat_sessions_recent_idx on public.chat_sessions (last_message_at desc);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  role text not null check (role in ('customer', 'assistant', 'agent', 'system')),
  body text not null default '',
  cards jsonb not null default '[]',
  meta jsonb not null default '{}', -- topic, time taken, tokens, whether it failed or couldn't answer
  helpful boolean,
  author_id uuid,
  created_at timestamptz not null default now()
);
create index chat_messages_session_idx on public.chat_messages (session_id, id);
create index chat_messages_created_idx on public.chat_messages (created_at);

-- One-time codes that prove an order belongs to the person asking.
create table public.chat_codes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null default now() + interval '10 minutes',
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index chat_codes_session_idx on public.chat_codes (session_id, created_at desc);
create index chat_codes_order_idx on public.chat_codes (order_id, created_at desc);

create sequence public.ticket_numbers;
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'T-' || lpad(nextval('public.ticket_numbers')::text, 5, '0'),
  session_id uuid references public.chat_sessions (id) on delete set null,
  name text not null check (length(name) <= 120),
  email text not null check (length(email) <= 200),
  phone text check (length(phone) <= 20),
  message text not null check (length(message) <= 2000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  assigned_to uuid references public.admin_users (user_id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index support_tickets_session_idx on public.support_tickets (session_id);

create trigger audit after insert or update or delete on public.ai_settings for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.chat_faqs for each row execute function private.write_audit();
create trigger audit after update on public.support_tickets for each row execute function private.write_audit();

-- Checks a code in one step, so two guesses at once can't slip past the limit of five.
create function public.verify_chat_code(p_session uuid, p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.chat_codes;
begin
  select * into c from public.chat_codes where session_id = p_session and verified_at is null
    order by created_at desc limit 1 for update;
  if not found or c.expires_at < now() or c.attempts >= 5 then return null; end if;
  if c.code_hash <> p_hash then
    update public.chat_codes set attempts = attempts + 1 where id = c.id;
    return null;
  end if;
  update public.chat_codes set verified_at = now() where id = c.id;
  return c.order_id;
end $$;

create function public.admin_chat_reply(p_session uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if coalesce(trim(p_body), '') = '' then raise exception 'Write a reply first'; end if;
  insert into public.chat_messages (session_id, role, body, author_id) values (p_session, 'agent', left(trim(p_body), 4000), auth.uid());
  update public.chat_sessions set status = 'human', assigned_to = coalesce(assigned_to, auth.uid()), last_message_at = now(), admin_seen_at = now()
  where id = p_session;
  update public.support_tickets set status = 'in_progress', assigned_to = coalesce(assigned_to, auth.uid())
  where session_id = p_session and status = 'open';
end $$;

create function public.admin_chat_stats(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(p_days, 1), 365));
begin
  perform private.require_admin();
  return jsonb_build_object(
    'chats', (select count(*) from public.chat_sessions where created_at >= since),
    'handed_over', (select count(distinct session_id) from public.support_tickets where created_at >= since),
    'ai_replies', (select count(*) from public.chat_messages where role = 'assistant' and created_at >= since and meta ? 'ms'),
    'avg_ms', (select round(avg((meta ->> 'ms')::numeric)) from public.chat_messages where role = 'assistant' and created_at >= since and meta ? 'ms'),
    'failed', (select count(*) from public.chat_messages where role = 'assistant' and created_at >= since and meta ->> 'fallback' = 'error'),
    'helpful', (select count(*) from public.chat_messages where helpful and created_at >= since),
    'unhelpful', (select count(*) from public.chat_messages where not helpful and created_at >= since),
    'tokens_in', (select coalesce(sum((meta ->> 'in')::bigint), 0) from public.chat_messages where created_at >= since),
    'tokens_out', (select coalesce(sum((meta ->> 'out')::bigint), 0) from public.chat_messages where created_at >= since),
    'topics', (select coalesce(jsonb_agg(to_jsonb(t) order by t.n desc), '[]') from (select meta ->> 'topic' as topic, count(*) n,
        (array_agg(left(body, 140) order by id desc))[1:3] as examples from public.chat_messages
        where role = 'customer' and created_at >= since and meta ? 'topic' group by 1) t),
    'gaps', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from (select id, session_id, meta ->> 'gap' as question, created_at from public.chat_messages
        where created_at >= since and meta ? 'gap' order by id desc limit 30) g));
end $$;
