-- Pilot candidate for the approved database only. Deployment and user-facing provider activation are independent.
create schema if not exists coach_owner_private;
revoke all on schema coach_owner_private from public, anon, authenticated;

create table coach_owner_private.consent (
  subject uuid primary key references auth.users(id) on delete cascade,
  version text not null check(version='coach-owner-v1'),
  enabled boolean not null,
  updated_at timestamptz not null default now()
);
create table coach_owner_private.daily_budget (
  utc_day date primary key,
  used smallint not null check(used between 0 and 8)
);
create table coach_owner_private.daily_per_account (
  utc_day date not null,
  subject uuid not null references auth.users(id) on delete cascade,
  used smallint not null check(used between 1 and 2),
  primary key(utc_day,subject)
);
revoke all on all tables in schema coach_owner_private from public, anon, authenticated;

create function public.owner_coach_consent_state()
returns boolean language sql security definer set search_path=''
as $$
  select coalesce((select enabled from coach_owner_private.consent
    where subject=auth.uid() and version='coach-owner-v1'),false);
$$;
create function public.owner_coach_set_consent(p_enabled boolean,p_version text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or p_enabled is null or p_version is distinct from 'coach-owner-v1' then return false; end if;
 insert into coach_owner_private.consent(subject,version,enabled) values(actor,'coach-owner-v1',p_enabled)
 on conflict(subject) do update set enabled=excluded.enabled,updated_at=now();
 return true;
end;
$$;
create function public.owner_coach_try_daily_slot()
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
declare today_utc date:=(now() at time zone 'UTC')::date;
declare admitted smallint;
begin
 if actor is null or not public.owner_coach_consent_state() then return false; end if;
 insert into coach_owner_private.daily_budget(utc_day,used) values(today_utc,0) on conflict do nothing;
 perform 1 from coach_owner_private.daily_budget where utc_day=today_utc and used<8 for update;
 if not found or not public.owner_coach_consent_state() then return false; end if;
 insert into coach_owner_private.daily_per_account(utc_day,subject,used) values(today_utc,actor,1)
 on conflict(utc_day,subject) do update set used=coach_owner_private.daily_per_account.used+1
 where coach_owner_private.daily_per_account.used<2 returning used into admitted;
 if admitted is null then return false; end if;
 update coach_owner_private.daily_budget set used=used+1 where utc_day=today_utc;
 return true;
end;
$$;
revoke all on function public.owner_coach_consent_state() from public, anon, authenticated;
revoke all on function public.owner_coach_set_consent(boolean,text) from public, anon, authenticated;
revoke all on function public.owner_coach_try_daily_slot() from public, anon, authenticated;
grant execute on function public.owner_coach_consent_state() to authenticated;
grant execute on function public.owner_coach_set_consent(boolean,text) to authenticated;
grant execute on function public.owner_coach_try_daily_slot() to authenticated;
