begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(43818001);
do $$ begin
 if not exists(select from cc.migrations where version='044' and checksum='bda67043073cd9c175f3680f7e4f72a0349be151dff6f5f26640990c26ca21ab') then raise exception 'Expected 044'; end if;
end $$;

create table cc.otp_windows (
 bucket text primary key,
 expires timestamptz not null,
 hits integer not null
);
create index otp_expiry on cc.otp_windows(expires);
alter table cc.otp_windows enable row level security;
revoke all on cc.otp_windows from public, anon, authenticated;

-- Reserve all applicable windows in a consistent order, across function instances.
create function public.reserve_otp(ip_hash text, address_hash text, verifying boolean)
returns integer language plpgsql security definer set search_path = pg_catalog, cc as $$
declare
 r record;
 slot cc.otp_windows;
 stamp timestamptz := clock_timestamp();
begin
 if ip_hash is null or address_hash is null or verifying is null or ip_hash !~ '^[a-f0-9]{64}$' or address_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid bucket'; end if;
 delete from cc.otp_windows where bucket in (select bucket from cc.otp_windows where expires<=stamp order by expires limit 100 for update skip locked);
 for r in select * from (values
 (1,'ip:'||ip_hash,30,60,true),
 (2,'mail:'||ip_hash,20,3600,not verifying),
 (3,'send:'||address_hash,1,60,not verifying),
 (4,'hour:'||address_hash,6,3600,not verifying),
 (5,'attempt:'||address_hash,5,600,verifying)
 ) as limits(position_id,k,cap,seconds,enabled) where enabled order by position_id loop
   insert into cc.otp_windows as w values(r.k,stamp+make_interval(secs=>r.seconds),1)
   on conflict(bucket) do update set hits=case when w.expires<=stamp then 1 else w.hits+1 end,
    expires=case when w.expires<=stamp then excluded.expires else w.expires end returning * into slot;
   if slot.hits>r.cap then return greatest(1,ceil(extract(epoch from slot.expires-stamp))::integer); end if;
 end loop;
 return 0;
end $$;
revoke all on function public.reserve_otp(text,text,boolean) from public, anon, authenticated;
grant execute on function public.reserve_otp(text,text,boolean) to service_role;
insert into cc.migrations(version,checksum) values ('045','1c63503e51e928c5c12fc296eb751795a3cec518fc46293b4b19a4f56914adca');
commit;
