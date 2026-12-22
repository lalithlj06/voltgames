-- Only the Vercel room API knows the gateway secret. Store its SHA-256 digest.
create schema if not exists volt_private;
revoke all on schema volt_private from public, anon, authenticated;
create table volt_private.gateway (
  singleton boolean primary key default true check (singleton),
  digest text not null check(length(digest)=64)
);
create table volt_private.rooms (
  room_key text primary key,
  revision uuid not null default gen_random_uuid(),
  payload jsonb not null,
  expires_at timestamptz not null default now()+interval '6 hours'
);
create index volt_room_expiry on volt_private.rooms(expires_at);
alter table volt_private.gateway enable row level security;
alter table volt_private.rooms enable row level security;

create function public.volt_room_v2(
  gateway_key text, room_id text, operation text, expected uuid default null, next_state jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_room volt_private.rooms%rowtype;
begin
  if not exists(select 1 from volt_private.gateway where digest=encode(sha256(convert_to(gateway_key,'UTF8')),'hex')) then
    raise insufficient_privilege using message='Gateway authentication failed';
  end if;
  if operation='read' then
    select * into current_room from volt_private.rooms where room_key=room_id and expires_at>now();
    if not found then return '{}'::jsonb; end if;
    return jsonb_build_object('revision',current_room.revision,'state',current_room.payload);
  end if;
  if operation is distinct from 'swap' then raise exception 'Unknown operation'; end if;
  -- Serialize commits per room. A stale writer must recheck the newest lobby and player count.
  perform pg_advisory_xact_lock(hashtextextended(room_id,0));
  delete from volt_private.rooms where room_key=room_id and expires_at<=now();
  select * into current_room from volt_private.rooms where room_key=room_id;
  if current_room.revision is distinct from expected then return 'false'::jsonb; end if;
  if next_state is null then
    delete from volt_private.rooms where room_key=room_id;
  else
    insert into volt_private.rooms(room_key,payload) values(room_id,next_state)
    on conflict(room_key) do update set revision=gen_random_uuid(), payload=excluded.payload, expires_at=excluded.expires_at;
  end if;
  -- Realtime carries no game data. A notification only triggers an authorized read.
  perform realtime.send('{}'::jsonb,'changed','volt:'||coalesce(current_room.payload->>'topic',next_state->>'topic'),false);
  return 'true'::jsonb;
end $$;
revoke all on function public.volt_room_v2(text,text,text,uuid,jsonb) from public;
grant execute on function public.volt_room_v2(text,text,text,uuid,jsonb) to anon;
