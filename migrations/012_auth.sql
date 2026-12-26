begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='001' and checksum='62859abb9fffe86581f1dc6f9b72400e4bd5dd839efb958e04abb6a65bdf45c7')
    or exists(select from cc.migrations where version='012') then
   raise exception 'Unexpected migration order: 012';
 end if;
end $$;
create schema if not exists cc;
revoke all on schema cc from public;
grant usage on schema cc to authenticated,anon;

create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 role text not null default 'student' check(role in ('student','owner','moderator','admin')),
 first_name text check(length(first_name)<=80),last_name text check(length(last_name)<=80),
 avatar text,city text, interests text[], budget integer check(budget>=0), format text,
 lang text check(lang in ('ru','uz','en')), private_history boolean not null default false,
 price_alerts boolean not null default true, created_at timestamptz not null default now());
alter table profiles enable row level security;

create function cc.has_role(variadic roles text[]) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and role=any(roles))
$$;
create function cc.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(id) values(new.id) on conflict do nothing; return new; end $$;
create trigger cc_user after insert on auth.users for each row execute function cc.new_profile();
insert into profiles(id) select id from auth.users on conflict do nothing;
revoke all on profiles from public,anon,authenticated;
grant select,update(first_name,last_name,avatar,city,interests,budget,format,lang,private_history,price_alerts) on profiles to authenticated;
create policy own_profile on profiles for select to authenticated using(id=auth.uid() or cc.has_role('admin'));
create policy edit_profile on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create function public.assign_role(person uuid, new_role text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not cc.has_role('admin') or person=auth.uid() then raise exception 'Access denied'; end if;
 update public.profiles set role=new_role where id=person;
 if not found then raise exception 'Profile not found'; end if;
end $$;
revoke execute on function assign_role from public,anon;
grant execute on function assign_role to authenticated;
revoke all on function cc.new_profile() from public,anon,authenticated;
revoke all on function cc.has_role(text[]) from public;
grant execute on function cc.has_role(text[]) to anon,authenticated;
insert into cc.migrations(version,checksum) values ('012','88a0874ec3b033ce4671945d3cb5e476620545aab32c2271b25a78166d235b05');
commit;
