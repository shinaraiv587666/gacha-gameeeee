import { getSupabaseClient } from '../lib/supabase';
import type { Participant, StorySession } from '../types/story';
import { normalizeRoomCodeInput } from './ideFormat';

export interface SyncedRoomPayload {
  roomCode: string;
  version: number;
  session: StorySession;
  onlineCount?: number;
}

export interface JoinRoomResult extends SyncedRoomPayload {
  participant: Participant;
}

export interface RoomSubscriptionCallbacks {
  onRemoteSession: (session: StorySession, version: number) => void;
  onPresence: (onlineCount: number) => void;
}

const HUMAN_ACCENTS = ['#E53E3E', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B'];

async function requestJson<T>(
  url: string,
  method: 'GET' | 'POST' | 'PUT',
  body?: unknown
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `房间同步请求失败（HTTP ${res.status}）`
    );
  }
  return data as T;
}

export async function createSyncedRoom(
  session: StorySession
): Promise<SyncedRoomPayload> {
  const supabase = getSupabaseClient();
  const code = session.roomCode.trim().toUpperCase();
  const normalizedSession: StorySession = {
    ...session,
    roomCode: code,
    title: session.title.trim() || '未命名故事',
    genreId: session.genreId?.trim() || 'freeform',
    genreName: session.genreName?.trim() || '自由创作',
    toneGuide: session.toneGuide ?? '',
  };

  if (supabase) {
    const { data, error } = await supabase
      .from('rooms')
      .upsert(
        {
          room_code: code,
          title: normalizedSession.title,
          genre_id: normalizedSession.genreId,
          genre_name: normalizedSession.genreName,
          version: 1,
          current_turn_index: normalizedSession.currentTurnIndex,
          is_turn_locked: normalizedSession.isTurnLocked,
          locked_by_id: normalizedSession.lockedById,
          session_json: normalizedSession,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_code' }
      )
      .select('version, session_json')
      .single();

    if (error) {
      throw new Error(`创建联机房间失败：${error.message}`);
    }
    return {
      roomCode: code,
      version: Number(data?.version ?? 1),
      session: (data?.session_json as StorySession) ?? normalizedSession,
    };
  }

  return requestJson<SyncedRoomPayload>('/api/rooms', 'POST', {
    session: normalizedSession,
  });
}

export async function joinSyncedRoom(
  rawRoomCode: string,
  nickname: string
): Promise<JoinRoomResult> {
  const code = normalizeRoomCodeInput(rawRoomCode);
  const cleanName = nickname.trim().slice(0, 20);
  if (!/^[A-Z0-9]{4,12}$/.test(code)) {
    throw new Error('请输入正确的分支/会话号（4-12 位字母或数字）。');
  }
  if (!cleanName) {
    throw new Error('请输入你的联机昵称。');
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('rooms')
      .select('version, session_json')
      .eq('room_code', code)
      .single();

    if (error || !data) {
      throw new Error('未找到该房间号，请确认房主已开局并核对房间号。');
    }

    const currentSession = data.session_json as StorySession;
    const existingHuman = currentSession.participants.find(
      (p) => p.kind === 'human' && p.name === cleanName
    );

    if (existingHuman) {
      return {
        roomCode: code,
        version: Number(data.version ?? 1),
        session: currentSession,
        participant: existingHuman,
      };
    }

    const humanCount = currentSession.participants.filter(
      (p) => p.kind === 'human'
    ).length;
    const newParticipant: Participant = {
      id: `human-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      kind: 'human',
      personaTitle: '联机好友 · 真人玩家',
      styleTag: '好友',
      accentHex: HUMAN_ACCENTS[humanCount % HUMAN_ACCENTS.length],
    };
    const nextSession: StorySession = {
      ...currentSession,
      participants: [...currentSession.participants, newParticipant],
    };
    const nextVersion = Number(data.version ?? 1) + 1;

    const { error: updateErr } = await supabase
      .from('rooms')
      .update({
        version: nextVersion,
        session_json: nextSession,
        updated_at: new Date().toISOString(),
      })
      .eq('room_code', code);

    if (updateErr) {
      throw new Error(`加入房间失败：${updateErr.message}`);
    }

    return {
      roomCode: code,
      version: nextVersion,
      session: nextSession,
      participant: newParticipant,
    };
  }

  return requestJson<JoinRoomResult>(
    `/api/rooms/${encodeURIComponent(code)}/join`,
    'POST',
    { nickname: cleanName }
  );
}

export async function acquireSyncedTurnLock(
  roomCode: string,
  participantId: string
): Promise<{ version: number; session: StorySession }> {
  const code = roomCode.trim().toUpperCase();
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase.rpc('acquire_turn_lock', {
      p_room_code: code,
      p_participant_id: participantId,
    });
    if (error) {
      throw new Error(`锁坑失败：${error.message}`);
    }
    const payload = data as {
      ok?: boolean;
      error?: string;
      version?: number;
      session?: StorySession;
    };
    if (!payload?.ok || !payload.session) {
      throw new Error(payload?.error || '当前回合已被其他玩家锁定。');
    }
    return {
      version: Number(payload.version ?? 1),
      session: payload.session,
    };
  }

  return requestJson<{ version: number; session: StorySession }>(
    `/api/rooms/${encodeURIComponent(code)}/lock`,
    'POST',
    { participantId }
  );
}

export async function releaseSyncedTurnLock(
  roomCode: string,
  actorId: string,
  isHost: boolean
): Promise<{ version: number; session: StorySession }> {
  const code = roomCode.trim().toUpperCase();
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase.rpc('release_turn_lock', {
      p_room_code: code,
      p_actor_id: actorId,
      p_is_host: isHost,
    });
    if (error) {
      throw new Error(`收回接力棒失败：${error.message}`);
    }
    const payload = data as {
      ok?: boolean;
      error?: string;
      version?: number;
      session?: StorySession;
    };
    if (!payload?.ok || !payload.session) {
      throw new Error(payload?.error || '无法收回接力棒。');
    }
    return {
      version: Number(payload.version ?? 1),
      session: payload.session,
    };
  }

  return requestJson<{ version: number; session: StorySession }>(
    `/api/rooms/${encodeURIComponent(code)}/unlock`,
    'POST',
    { actorId }
  );
}

export async function pushSyncedRoomState(
  roomCode: string,
  session: StorySession,
  currentVersion: number
): Promise<{ version: number; session: StorySession }> {
  const code = roomCode.trim().toUpperCase();
  const supabase = getSupabaseClient();

  if (supabase) {
    const nextVersion = currentVersion + 1;
    const { error } = await supabase
      .from('rooms')
      .update({
        version: nextVersion,
        current_turn_index: session.currentTurnIndex,
        is_turn_locked: session.isTurnLocked,
        locked_by_id: session.lockedById,
        locked_at: session.isTurnLocked ? new Date().toISOString() : null,
        session_json: session,
        updated_at: new Date().toISOString(),
      })
      .eq('room_code', code);

    if (error) {
      throw new Error(`同步房间进度失败：${error.message}`);
    }
    return { version: nextVersion, session };
  }

  return requestJson<{ version: number; session: StorySession }>(
    `/api/rooms/${encodeURIComponent(code)}/state`,
    'PUT',
    { session }
  );
}

/**
 * Subscribes to live multiplayer room updates & presence via Supabase Realtime
 * when configured, or automatically via the built-in server WebSocket (/ws/rooms).
 */
export function subscribeToRoom(
  roomCode: string,
  clientId: string,
  callbacks: RoomSubscriptionCallbacks
): () => void {
  const code = roomCode.trim().toUpperCase();
  const supabase = getSupabaseClient();

  if (supabase) {
    const channel = supabase
      .channel(`room:${code}`, {
        config: {
          presence: { key: clientId },
        },
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `room_code=eq.${code}`,
        },
        (payload) => {
          const row = payload.new as {
            version?: number;
            session_json?: StorySession;
          };
          if (row?.session_json) {
            callbacks.onRemoteSession(
              row.session_json,
              Number(row.version ?? 1)
            );
          }
        }
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const count = Object.keys(state).length;
        callbacks.onPresence(Math.max(1, count));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  // Built-in server-authoritative WebSocket real-time channel with auto-reconnect
  let closedByUser = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let retryDelay = 1000;

  const connect = () => {
    if (closedByUser || typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/rooms?code=${encodeURIComponent(
      code
    )}&clientId=${encodeURIComponent(clientId)}`;

    try {
      socket = new WebSocket(wsUrl);
    } catch {
      return;
    }

    socket.onopen = () => {
      retryDelay = 1000;
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          version?: number;
          session?: StorySession;
          onlineCount?: number;
        };
        if (msg.type === 'room:state' && msg.session) {
          callbacks.onRemoteSession(msg.session, Number(msg.version ?? 1));
          if (typeof msg.onlineCount === 'number') {
            callbacks.onPresence(Math.max(1, msg.onlineCount));
          }
        } else if (
          msg.type === 'room:presence' &&
          typeof msg.onlineCount === 'number'
        ) {
          callbacks.onPresence(Math.max(1, msg.onlineCount));
        }
      } catch {
        // Ignore malformed packets
      }
    };

    socket.onclose = () => {
      if (closedByUser) return;
      reconnectTimer = window.setTimeout(() => {
        retryDelay = Math.min(8000, retryDelay * 1.6);
        connect();
      }, retryDelay);
    };
  };

  connect();

  return () => {
    closedByUser = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  };
}
