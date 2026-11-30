/**
 * Server-authoritative multiplayer room store for built-in WebSocket real-time sync.
 * Mirrors the exact concurrency & atomic lock semantics of /supabase/schema.sql
 * so multiplayer rooms and turn locking work identically out-of-the-box in preview
 * and when backed by Supabase Realtime in production.
 */

import type { Participant, StorySession } from '../types/story.ts';

export interface StoredRoom {
  roomCode: string;
  version: number;
  session: StorySession;
  updatedAt: number;
}

const ROOM_CODE_REGEX = /^[A-Z0-9]{4,12}$/;
const HUMAN_ACCENTS = ['#E53E3E', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B'];

export function sanitizeRoomCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^(ROOM\/|BRANCH\/|FEAT\/|#?ISSUE-)/i, '');
  if (!ROOM_CODE_REGEX.test(cleaned)) return null;
  return cleaned;
}

export class RoomStore {
  private rooms = new Map<string, StoredRoom>();
  private presence = new Map<string, Set<string>>();

  createOrUpsertRoom(session: StorySession): StoredRoom {
    const code = sanitizeRoomCode(session.roomCode);
    if (!code) {
      throw new Error('无效的房间号格式（仅支持 4-12 位字母与数字）。');
    }
    const existing = this.rooms.get(code);
    const nextVersion = existing ? existing.version + 1 : 1;
    const record: StoredRoom = {
      roomCode: code,
      version: nextVersion,
      session: { ...session, roomCode: code },
      updatedAt: Date.now(),
    };
    this.rooms.set(code, record);
    return record;
  }

  getRoom(rawCode: string): StoredRoom | null {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return null;
    return this.rooms.get(code) ?? null;
  }

  joinRoom(
    rawCode: string,
    nickname: string
  ): { room: StoredRoom; participant: Participant } | { error: string; status: number } {
    const room = this.getRoom(rawCode);
    if (!room) {
      return { status: 404, error: '未找到该房间号，请确认房主已开局并核对房间号。' };
    }
    const cleanName = nickname.trim().slice(0, 20);
    if (!cleanName) {
      return { status: 400, error: '请输入你的加入昵称。' };
    }

    // Re-attach if a human participant with the same name already exists
    const existingHuman = room.session.participants.find(
      (p) => p.kind === 'human' && p.name === cleanName
    );
    if (existingHuman) {
      return { room, participant: existingHuman };
    }

    const humanCount = room.session.participants.filter(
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
      ...room.session,
      participants: [...room.session.participants, newParticipant],
    };
    const updated: StoredRoom = {
      roomCode: room.roomCode,
      version: room.version + 1,
      session: nextSession,
      updatedAt: Date.now(),
    };
    this.rooms.set(room.roomCode, updated);
    return { room: updated, participant: newParticipant };
  }

  /**
   * Atomic turn-lock acquisition. Rejects with 409 Conflict if another player
   * already holds the turn lock.
   */
  acquireLock(
    rawCode: string,
    participantId: string
  ): { room: StoredRoom } | { error: string; status: number } {
    const room = this.getRoom(rawCode);
    if (!room) {
      return { status: 404, error: '房间不存在或已失效。' };
    }
    const currentWriter =
      room.session.participants[room.session.currentTurnIndex];
    if (!currentWriter) {
      return { status: 400, error: '当前房间无有效执笔成员。' };
    }
    if (
      room.session.isTurnLocked &&
      room.session.lockedById &&
      room.session.lockedById !== participantId
    ) {
      const holder = room.session.participants.find(
        (p) => p.id === room.session.lockedById
      );
      return {
        status: 409,
        error: `当前回合已被「${holder?.name ?? '其他玩家'}」锁定执笔，请稍候围观。`,
      };
    }
    if (currentWriter.id !== participantId) {
      return {
        status: 403,
        error: `当前顺位轮到「${currentWriter.name}」，暂不可越位锁定。`,
      };
    }

    const updated: StoredRoom = {
      roomCode: room.roomCode,
      version: room.version + 1,
      session: {
        ...room.session,
        isTurnLocked: true,
        lockedById: participantId,
      },
      updatedAt: Date.now(),
    };
    this.rooms.set(room.roomCode, updated);
    return { room: updated };
  }

  releaseLock(
    rawCode: string,
    actorId: string
  ): { room: StoredRoom } | { error: string; status: number } {
    const room = this.getRoom(rawCode);
    if (!room) {
      return { status: 404, error: '房间不存在。' };
    }
    const actor = room.session.participants.find((p) => p.id === actorId);
    const isHost = actor?.isHost === true;
    if (
      room.session.isTurnLocked &&
      room.session.lockedById &&
      room.session.lockedById !== actorId &&
      !isHost
    ) {
      return {
        status: 403,
        error: '仅当前执笔者本人或房主可收回接力棒。',
      };
    }

    const updated: StoredRoom = {
      roomCode: room.roomCode,
      version: room.version + 1,
      session: {
        ...room.session,
        isTurnLocked: false,
        lockedById: null,
      },
      updatedAt: Date.now(),
    };
    this.rooms.set(room.roomCode, updated);
    return { room: updated };
  }

  updateSessionState(
    rawCode: string,
    nextSession: StorySession
  ): { room: StoredRoom } | { error: string; status: number } {
    const room = this.getRoom(rawCode);
    if (!room) {
      return { status: 404, error: '房间不存在。' };
    }
    // Deduplicate turns by id for idempotency across reconnects
    const seenTurnIds = new Set<string>();
    const dedupedTurns = nextSession.turns.filter((t) => {
      if (seenTurnIds.has(t.id)) return false;
      seenTurnIds.add(t.id);
      return true;
    });

    const updated: StoredRoom = {
      roomCode: room.roomCode,
      version: room.version + 1,
      session: {
        ...nextSession,
        roomCode: room.roomCode,
        turns: dedupedTurns,
      },
      updatedAt: Date.now(),
    };
    this.rooms.set(room.roomCode, updated);
    return { room: updated };
  }

  trackClientConnected(rawCode: string, clientId: string): number {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return 0;
    let set = this.presence.get(code);
    if (!set) {
      set = new Set();
      this.presence.set(code, set);
    }
    set.add(clientId);
    return set.size;
  }

  trackClientDisconnected(rawCode: string, clientId: string): number {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return 0;
    const set = this.presence.get(code);
    if (!set) return 0;
    set.delete(clientId);
    if (set.size === 0) {
      this.presence.delete(code);
      return 0;
    }
    return set.size;
  }

  getOnlineCount(rawCode: string): number {
    const code = sanitizeRoomCode(rawCode);
    if (!code) return 0;
    return this.presence.get(code)?.size ?? 0;
  }
}
