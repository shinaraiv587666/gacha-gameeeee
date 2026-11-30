import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  handleAiConditionCard,
  handleAiFinale,
  handleAiPolish,
  handleAiRandomTeammate,
  handleAiTeammateTurn,
  handleGmResolve,
} from './src/server/gmHandlers.ts';
import { RoomStore, sanitizeRoomCode } from './src/server/roomStore.ts';
import type { StorySession } from './src/types/story.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const roomStore = new RoomStore();
const roomSockets = new Map<string, Set<WebSocket>>();

function broadcastRoomEvent(
  roomCode: string,
  payload: Record<string, unknown>
) {
  const sockets = roomSockets.get(roomCode);
  if (!sockets || sockets.size === 0) return;
  const serialized = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // 1. Vendor-Agnostic OpenAI-Compatible AI Routes (API Key stays server-side)
  // =========================================================================
  app.post('/api/gm/resolve', async (req, res) => {
    const result = await handleGmResolve((req.body ?? {}) as Record<string, unknown>);
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai/polish', async (req, res) => {
    const result = await handleAiPolish((req.body ?? {}) as Record<string, unknown>);
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai/teammate-turn', async (req, res) => {
    const result = await handleAiTeammateTurn(
      (req.body ?? {}) as Record<string, unknown>
    );
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai/finale', async (req, res) => {
    const result = await handleAiFinale((req.body ?? {}) as Record<string, unknown>);
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai/condition-card', async (req, res) => {
    const result = await handleAiConditionCard(
      (req.body ?? {}) as Record<string, unknown>
    );
    return res.status(result.status).json(result.body);
  });

  app.post('/api/ai/random-teammate', async (req, res) => {
    const result = await handleAiRandomTeammate(
      (req.body ?? {}) as Record<string, unknown>
    );
    return res.status(result.status).json(result.body);
  });

  // =========================================================================
  // 2. Multiplayer Room & Atomic Turn-Lock APIs (WebSocket-broadcasted)
  // =========================================================================
  app.post('/api/rooms', (req, res) => {
    try {
      const { session } = (req.body ?? {}) as { session?: StorySession };
      if (!session || !session.roomCode || !Array.isArray(session.participants)) {
        return res.status(400).json({ error: '房间初始数据格式无效。' });
      }
      const normalizedSession: StorySession = {
        ...session,
        title: session.title?.trim() || '未命名故事',
        genreId: session.genreId?.trim() || 'freeform',
        genreName: session.genreName?.trim() || '自由创作',
        toneGuide: session.toneGuide ?? '',
      };
      const room = roomStore.createOrUpsertRoom(normalizedSession);
      const onlineCount = Math.max(1, roomStore.getOnlineCount(room.roomCode));
      broadcastRoomEvent(room.roomCode, {
        type: 'room:state',
        version: room.version,
        session: room.session,
        onlineCount,
      });
      return res.json({
        roomCode: room.roomCode,
        version: room.version,
        session: room.session,
        onlineCount,
      });
    } catch (err: unknown) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : '创建房间失败。',
      });
    }
  });

  app.get('/api/rooms/:code', (req, res) => {
    const room = roomStore.getRoom(req.params.code);
    if (!room) {
      return res.status(404).json({ error: '未找到该房间，请核对房间号。' });
    }
    return res.json({
      roomCode: room.roomCode,
      version: room.version,
      session: room.session,
      onlineCount: Math.max(1, roomStore.getOnlineCount(room.roomCode)),
    });
  });

  app.post('/api/rooms/:code/join', (req, res) => {
    const nickname = String((req.body as { nickname?: string })?.nickname ?? '');
    const result = roomStore.joinRoom(req.params.code, nickname);
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    const onlineCount = Math.max(1, roomStore.getOnlineCount(result.room.roomCode));
    broadcastRoomEvent(result.room.roomCode, {
      type: 'room:state',
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
    return res.json({
      roomCode: result.room.roomCode,
      version: result.room.version,
      session: result.room.session,
      participant: result.participant,
      onlineCount,
    });
  });

  app.post('/api/rooms/:code/lock', (req, res) => {
    const participantId = String(
      (req.body as { participantId?: string })?.participantId ?? ''
    );
    const result = roomStore.acquireLock(req.params.code, participantId);
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    const onlineCount = Math.max(1, roomStore.getOnlineCount(result.room.roomCode));
    broadcastRoomEvent(result.room.roomCode, {
      type: 'room:state',
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
    return res.json({
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
  });

  app.post('/api/rooms/:code/unlock', (req, res) => {
    const actorId = String((req.body as { actorId?: string })?.actorId ?? '');
    const result = roomStore.releaseLock(req.params.code, actorId);
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    const onlineCount = Math.max(1, roomStore.getOnlineCount(result.room.roomCode));
    broadcastRoomEvent(result.room.roomCode, {
      type: 'room:state',
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
    return res.json({
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
  });

  app.put('/api/rooms/:code/state', (req, res) => {
    const { session } = (req.body ?? {}) as { session?: StorySession };
    if (!session) {
      return res.status(400).json({ error: '缺少房间状态数据。' });
    }
    const result = roomStore.updateSessionState(req.params.code, session);
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    const onlineCount = Math.max(1, roomStore.getOnlineCount(result.room.roomCode));
    broadcastRoomEvent(result.room.roomCode, {
      type: 'room:state',
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
    return res.json({
      version: result.room.version,
      session: result.room.session,
      onlineCount,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // =========================================================================
  // 3. HTTP Server + Real-Time WebSocket Channel (/ws/rooms) on Port 3000
  // =========================================================================
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(
        request.url ?? '/',
        `http://${request.headers.host || 'localhost'}`
      );
      if (parsedUrl.pathname !== '/ws/rooms') {
        return;
      }
      const code = sanitizeRoomCode(parsedUrl.searchParams.get('code') ?? '');
      if (!code) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }
      const clientId =
        parsedUrl.searchParams.get('clientId') ||
        `client-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, code, clientId);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, roomCode: string, clientId: string) => {
    let set = roomSockets.get(roomCode);
    if (!set) {
      set = new Set();
      roomSockets.set(roomCode, set);
    }
    set.add(ws);

    const onlineCount = roomStore.trackClientConnected(roomCode, clientId);
    const existingRoom = roomStore.getRoom(roomCode);
    if (existingRoom && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'room:state',
          version: existingRoom.version,
          session: existingRoom.session,
          onlineCount,
        })
      );
    }
    broadcastRoomEvent(roomCode, {
      type: 'room:presence',
      onlineCount,
    });

    ws.on('close', () => {
      const currentSet = roomSockets.get(roomCode);
      if (currentSet) {
        currentSet.delete(ws);
        if (currentSet.size === 0) {
          roomSockets.delete(roomCode);
        }
      }
      const remaining = roomStore.trackClientDisconnected(roomCode, clientId);
      broadcastRoomEvent(roomCode, {
        type: 'room:presence',
        onlineCount: remaining,
      });
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
