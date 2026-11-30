-- ============================================================================
-- 《骰笔奇谭》 Supabase 多人房间与实时锁坑同步 Schema
-- 在 Supabase SQL Editor 中一次性执行此脚本，即可启用多人联机与实时锁坑。
-- ============================================================================

create table if not exists public.rooms (
  room_code text primary key check (room_code ~ '^[A-Z0-9]{4,12}$'),
  title text not null,
  genre_id text not null,
  genre_name text not null,
  version integer not null default 1,
  current_turn_index integer not null default 0,
  is_turn_locked boolean not null default false,
  locked_by_id text,
  locked_at timestamptz,
  session_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rooms_updated_at on public.rooms (updated_at desc);

-- ============================================================================
-- 原子锁坑 RPC：使用 FOR UPDATE 行锁，彻底杜绝多人同时点击「接棒写作」冲突
-- ============================================================================
create or replace function public.acquire_turn_lock(
  p_room_code text,
  p_participant_id text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_room public.rooms%rowtype;
  v_next_session jsonb;
begin
  select * into v_room
  from public.rooms
  where room_code = upper(trim(p_room_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '房间不存在');
  end if;

  -- 若锁已被他人占用且未超时（超过 15 分钟自动视为掉线释放）
  if v_room.is_turn_locked
     and v_room.locked_by_id is not null
     and v_room.locked_by_id <> p_participant_id
     and (v_room.locked_at is null or v_room.locked_at > now() - interval '15 minutes') then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'locked_by_id', v_room.locked_by_id,
      'error', '当前回合已被其他玩家锁定执笔'
    );
  end if;

  v_next_session := jsonb_set(
    jsonb_set(v_room.session_json, '{isTurnLocked}', 'true'::jsonb),
    '{lockedById}',
    to_jsonb(p_participant_id)
  );

  update public.rooms
  set
    is_turn_locked = true,
    locked_by_id = p_participant_id,
    locked_at = now(),
    version = v_room.version + 1,
    session_json = v_next_session,
    updated_at = now()
  where room_code = v_room.room_code;

  return jsonb_build_object(
    'ok', true,
    'version', v_room.version + 1,
    'session', v_next_session
  );
end;
$$;

-- ============================================================================
-- 原子释放接力棒 RPC（执笔者本人或房主均可收回）
-- ============================================================================
create or replace function public.release_turn_lock(
  p_room_code text,
  p_actor_id text,
  p_is_host boolean default false
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_room public.rooms%rowtype;
  v_next_session jsonb;
begin
  select * into v_room
  from public.rooms
  where room_code = upper(trim(p_room_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', '房间不存在');
  end if;

  if v_room.is_turn_locked
     and v_room.locked_by_id is not null
     and v_room.locked_by_id <> p_actor_id
     and not p_is_host then
    return jsonb_build_object('ok', false, 'error', '仅执笔者本人或房主可收回接力棒');
  end if;

  v_next_session := jsonb_set(
    jsonb_set(v_room.session_json, '{isTurnLocked}', 'false'::jsonb),
    '{lockedById}',
    'null'::jsonb
  );

  update public.rooms
  set
    is_turn_locked = false,
    locked_by_id = null,
    locked_at = null,
    version = v_room.version + 1,
    session_json = v_next_session,
    updated_at = now()
  where room_code = v_room.room_code;

  return jsonb_build_object(
    'ok', true,
    'version', v_room.version + 1,
    'session', v_next_session
  );
end;
$$;

-- ============================================================================
-- 开启 Row Level Security 与 Supabase Realtime 实时推送
-- ============================================================================
alter table public.rooms enable row level security;

-- 允许房间码参与者读写房间状态（正式生产环境可进一步结合 Supabase Auth 细分策略）
drop policy if exists "rooms_select_all" on public.rooms;
create policy "rooms_select_all"
  on public.rooms for select
  using (true);

drop policy if exists "rooms_insert_all" on public.rooms;
create policy "rooms_insert_all"
  on public.rooms for insert
  with check (true);

drop policy if exists "rooms_update_all" on public.rooms;
create policy "rooms_update_all"
  on public.rooms for update
  using (true)
  with check (true);

-- 将 rooms 表加入 supabase_realtime 发布以实时广播锁坑与剧情同步
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;
