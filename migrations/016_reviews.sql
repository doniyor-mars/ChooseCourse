begin;
set local search_path = public, pg_catalog;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='013' and checksum='bd7ac8fee14e03b890c08988da94bdd624c1f406c975a4f470357da66f0c0393')
    or exists(select from cc.migrations where version='016') then
   raise exception 'Unexpected migration order: 016';
 end if;
end $$;
create table center_members(
 id uuid primary key default gen_random_uuid(),center_id uuid not null references centers,
 user_id uuid not null references profiles, unique(center_id,user_id));
alter table center_members enable row level security;
create policy read_members on center_members for select to authenticated using(user_id=auth.uid() or cc.has_role('admin'));

create function cc.owns(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select cc.has_role('owner') and exists(select from public.center_members where center_id=cid and user_id=auth.uid())
$$;
create table feedback(
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles,
 center_id uuid not null references centers,rating integer not null check(rating between 1 and 5),
 body text not null check(length(trim(body)) between 5 and 3000), pros text check(length(pros)<=800), cons text check(length(cons)<=800),
 status text not null default 'pending' check(status in ('pending','published','rejected')),
 reply text check(length(reply)<=1500), helpful integer not null default 0,
 created_at timestamptz default now(), unique(user_id,center_id));
create table votes(id uuid primary key default gen_random_uuid(), feedback_id uuid not null references feedback on delete cascade,
 user_id uuid default auth.uid() not null references profiles, unique(feedback_id,user_id));
create table reports(id uuid primary key default gen_random_uuid(), feedback_id uuid not null references feedback on delete cascade,
 user_id uuid default auth.uid() not null references profiles, reason text not null check(length(trim(reason)) between 3 and 500),
 status text default 'pending' check(status in ('pending','closed')),created_at timestamptz default now(), unique(feedback_id,user_id));
alter table feedback enable row level security;
alter table votes enable row level security;
alter table reports enable row level security;
revoke all on feedback,votes,reports,center_members from public,anon,authenticated;
grant select on center_members,votes,reports to authenticated;
grant select(id,center_id,rating,body,pros,cons,status,reply,helpful,created_at) on feedback to anon,authenticated;
create function public.my_feedback_ids() returns setof uuid language sql stable security definer set search_path='' as $$
 select id from public.feedback where user_id=auth.uid()
$$;
revoke all on function public.my_feedback_ids() from public,anon;
grant execute on function public.my_feedback_ids() to authenticated;
grant insert(center_id,rating,body,pros,cons),update(rating,body,pros,cons),delete on feedback to authenticated;
grant insert(feedback_id) on votes to authenticated;
grant insert(feedback_id,reason),update(status) on reports to authenticated;
create policy view_feedback on feedback for select using(status='published' or user_id=auth.uid() or cc.has_role('admin','moderator'));
create policy write_feedback on feedback for insert to authenticated with check(user_id=auth.uid() and not cc.owns(center_id));
create policy change_feedback on feedback for update to authenticated using(user_id=auth.uid() and not cc.owns(center_id));
create policy remove_feedback on feedback for delete to authenticated using(user_id=auth.uid());
create policy vote on votes for insert to authenticated with check(user_id=auth.uid() and exists(select from feedback where id=feedback_id and status='published' and id not in (select public.my_feedback_ids())));
create policy own_votes on votes for select to authenticated using(user_id=auth.uid());
create policy report on reports for insert to authenticated with check(user_id=auth.uid() and exists(select from feedback where id=feedback_id and status='published'));
create policy see_reports on reports for select to authenticated using(cc.has_role('admin','moderator'));
create policy handle_reports on reports for update to authenticated using(cc.has_role('admin','moderator'));

create function cc.pending_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then perform pg_advisory_xact_lock(hashtext(auth.uid()::text)); end if;
 if tg_op='INSERT' and exists(select from public.feedback where user_id=auth.uid() and created_at>now()-interval '1 minute') then raise exception 'Rate limit exceeded'; end if;
 new.status='pending'; new.reply=null; return new;
end $$;
create trigger pending_review before insert or update of rating,body,pros,cons on feedback for each row execute function cc.pending_review();
create function cc.count_votes() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.feedback set helpful=helpful+1 where id=new.feedback_id;return new; end $$;
create trigger count_votes after insert on votes for each row execute function cc.count_votes();
create function public.review_action(record_id uuid,decision text,answer text default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if decision='reply' then
 update public.feedback set reply=answer where id=record_id and status='published' and cc.owns(center_id);
 elsif cc.has_role('admin','moderator') then
 update public.feedback set status=decision where id=record_id;
 else raise exception 'Access denied';end if;
 if not found then raise exception 'Access denied';end if;
end $$;
revoke execute on function review_action from public,anon;
grant execute on function review_action to authenticated;
revoke all on function cc.pending_review() from public,anon,authenticated;
revoke all on function cc.count_votes() from public,anon,authenticated;
revoke all on function cc.owns(uuid) from public;
grant execute on function cc.owns(uuid) to anon,authenticated;
insert into cc.migrations(version,checksum) values ('016','c8b9a62b674c86d4b0fe1721cac6aa792ed80713fba187922e82a902b7bf446c');
commit;
