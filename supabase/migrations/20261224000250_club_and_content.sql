-- MIDNATURE: Harvest Club, coming-soon alerts, recipes and lab reports.

create table public.club_plans (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete restrict, -- the pack each delivery sends; its price is the plan price
  kicker text,
  name text not null,
  period_label text not null default 'month',
  interval_days integer not null check (interval_days between 7 and 366),
  description text,
  features text[] not null default '{}',
  is_highlighted boolean not null default false,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.club_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null references public.club_plans (id) on delete restrict,
  email text not null,
  phone text not null,
  address jsonb not null,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  next_order_on date not null,
  last_problem text,
  created_at timestamptz not null default now()
);
create unique index club_one_per_plan on public.club_members (user_id, plan_id) where status <> 'cancelled';
create index club_due_idx on public.club_members (next_order_on) where status = 'active';

create table public.product_alerts (
  product_id uuid not null references public.products (id) on delete cascade,
  email text not null check (email = lower(email) and length(email) <= 200),
  created_at timestamptz not null default now(),
  primary key (product_id, email)
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  minutes integer not null check (minutes > 0),
  kind text not null, -- Breakfast, Drink, Snack...
  summary text not null,
  image_url text,
  ingredients text[] not null default '{}',
  steps text[] not null default '{}',
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.lab_reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete set null,
  title text not null,
  batch_number text,
  lab_name text,
  tested_on date,
  results jsonb not null default '[]' check (jsonb_typeof(results) = 'array'), -- [{"label": "...", "value": "..."}]
  file_url text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  constraint published_reports_have_a_file check (not is_published or file_url is not null)
);

do $$
declare t text;
begin
  foreach t in array array['club_plans', 'club_members', 'recipes', 'lab_reports'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.write_audit()', t);
  end loop;
end $$;

-- Joining places the first cash-on-delivery order straight away and sets the date of the next.
create function public.join_club(p_user uuid, p_plan uuid, p_email text, p_phone text, p_address jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.club_plans; o jsonb;
begin
  select * into pl from public.club_plans where id = p_plan and is_active;
  if not found then raise exception 'This plan isn''t open right now' using errcode = 'P0001'; end if;
  if exists (select 1 from public.club_members where user_id = p_user and plan_id = p_plan and status <> 'cancelled') then
    raise exception 'You''re already on this plan. Manage it from your account.' using errcode = 'P0001';
  end if;
  o := public.place_order(jsonb_build_array(jsonb_build_object('variant_id', pl.variant_id, 'quantity', 1)), null, p_user, p_email, p_phone,
    p_address, 'cod', null, null, null, true);
  insert into public.club_members (user_id, plan_id, email, phone, address, next_order_on)
  values (p_user, p_plan, lower(p_email), p_phone, p_address, private.ist_date(now()) + pl.interval_days);
  return o;
end $$;

-- Places orders that have come due. A plan that can't be filled (no stock, say) keeps its date and says why.
create function public.run_club_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare m record; n integer := 0;
begin
  for m in select cm.*, p.variant_id, p.interval_days from public.club_members cm join public.club_plans p on p.id = cm.plan_id
    where cm.status = 'active' and cm.next_order_on <= private.ist_date(now()) order by cm.next_order_on for update of cm skip locked loop
    begin
      perform public.place_order(jsonb_build_array(jsonb_build_object('variant_id', m.variant_id, 'quantity', 1)), null, m.user_id, m.email,
        m.phone, m.address, 'cod', null, null, null, true);
      update public.club_members set next_order_on = private.ist_date(now()) + m.interval_days, last_problem = null where id = m.id;
      n := n + 1;
    exception when others then
      update public.club_members set last_problem = sqlerrm where id = m.id;
    end;
  end loop;
  return n;
end $$;

-- Members (and admins) can pause, resume, skip one delivery or cancel.
create function public.set_club_membership(p_member uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.club_members; d integer;
begin
  select * into m from public.club_members where id = p_member for update;
  if not found or not (m.user_id = auth.uid() or public.is_admin()) then raise exception 'Membership not found' using errcode = 'P0001'; end if;
  if m.status = 'cancelled' then raise exception 'This membership has ended' using errcode = 'P0001'; end if;
  select interval_days into d from public.club_plans where id = m.plan_id;
  case p_action
    when 'pause' then update public.club_members set status = 'paused' where id = m.id;
    when 'resume' then update public.club_members set status = 'active', next_order_on = greatest(next_order_on, private.ist_date(now()) + 1) where id = m.id;
    when 'skip' then update public.club_members set next_order_on = next_order_on + d, last_problem = null where id = m.id;
    when 'cancel' then update public.club_members set status = 'cancelled' where id = m.id;
    else raise exception 'Unknown action' using errcode = 'P0001';
  end case;
end $$;
