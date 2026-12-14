-- Earlier consents are retained as records but never authorize the new disclosure.
alter table coach_owner_private.consent drop constraint consent_version_check;
alter table coach_owner_private.consent add constraint consent_version_check
  check (version in ('coach-owner-v1','coach-owner-v2'));
create or replace function public.owner_coach_consent_state()
returns boolean language sql security definer set search_path=''
as $$
  select coalesce((select enabled from coach_owner_private.consent
    where subject=auth.uid() and version='coach-owner-v2'),false);
$$;
create or replace function public.owner_coach_set_consent(p_enabled boolean,p_version text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or p_enabled is null or p_version is distinct from 'coach-owner-v2' then return false; end if;
 insert into coach_owner_private.consent(subject,version,enabled) values(actor,'coach-owner-v2',p_enabled)
 on conflict(subject) do update set version=excluded.version,enabled=excluded.enabled,updated_at=now();
 return true;
end;
$$;
