import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonObjectString,
  generateOpenAICompatJson,
  normalizeBaseUrl,
  resolveLlmConfig,
} from './llmClient.ts';
import { validateConditionCardServer } from './gmHandlers.ts';
import { RoomStore } from './roomStore.ts';
import { createSeedDemoSession } from '../data/presets.ts';

test('resolveLlmConfig reads standard 3-parameter OpenAI-compatible env vars', () => {
  const cfg = resolveLlmConfig({
    LLM_BASE_URL: 'https://api.deepseek.com/v1/',
    LLM_API_KEY: 'sk-test-123',
    LLM_MODEL: 'deepseek-chat',
  });
  assert.equal(cfg.baseUrl, 'https://api.deepseek.com/v1');
  assert.equal(cfg.apiKey, 'sk-test-123');
  assert.equal(cfg.model, 'deepseek-chat');
});

test('normalizeBaseUrl strips trailing slashes and blocks invalid protocols', () => {
  assert.equal(
    normalizeBaseUrl('https://openrouter.ai/api/v1///'),
    'https://openrouter.ai/api/v1'
  );
  assert.throws(() => normalizeBaseUrl('ftp://bad.example.com'));
  assert.throws(() => normalizeBaseUrl('not-a-url'));
});

test('extractJsonObjectString unwraps fenced JSON blocks cleanly', () => {
  const fenced = '```json\n{"cardIntegrated": false, "roll": 3}\n```';
  assert.deepEqual(JSON.parse(extractJsonObjectString(fenced)), {
    cardIntegrated: false,
    roll: 3,
  });
});

test('generateOpenAICompatJson sends standard OpenAI Chat Completions payload', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedModel = '';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization;
    const parsedBody = JSON.parse(String(init?.body));
    capturedModel = parsedBody.model;
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"ok":true,"msg":"hello"}' } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const result = await generateOpenAICompatJson<{ ok: boolean; msg: string }>(
    { systemPrompt: 'sys', userPrompt: 'usr' },
    {
      config: {
        baseUrl: 'https://custom.llm.example/v1',
        apiKey: 'sk-custom-key',
        model: 'qwen-plus',
      },
      fetchImpl: mockFetch,
    }
  );

  assert.equal(capturedUrl, 'https://custom.llm.example/v1/chat/completions');
  assert.equal(capturedAuth, 'Bearer sk-custom-key');
  assert.equal(capturedModel, 'qwen-plus');
  assert.deepEqual(result, { ok: true, msg: 'hello' });
});

test('validateConditionCardServer rejects 111 and matches valid keyword tokens', () => {
  const card = {
    type: 'keyword',
    prompt: '一盘凉透的炒饭',
    matchTokens: ['炒饭', '凉透'],
  };
  assert.equal(validateConditionCardServer('111', card), false);
  assert.equal(validateConditionCardServer('我端出一盘炒饭', card), true);
});

test('RoomStore enforces atomic turn lock and prevents simultaneous hijacking', () => {
  const store = new RoomStore();
  const demo = createSeedDemoSession();
  store.createOrUpsertRoom(demo);

  const joined = store.joinRoom(demo.roomCode, '周明');
  assert.ok('participant' in joined);
  const friendId = joined.participant.id;

  // Host (current turn index 0) acquires lock cleanly
  const hostId = demo.participants[0].id;
  const lock1 = store.acquireLock(demo.roomCode, hostId);
  assert.ok('room' in lock1);
  assert.equal(lock1.room.session.isTurnLocked, true);
  assert.equal(lock1.room.session.lockedById, hostId);

  // Another player attempting to acquire lock gets 409 Conflict
  const lockConflict = store.acquireLock(demo.roomCode, friendId);
  assert.ok('error' in lockConflict);
  assert.equal(lockConflict.status, 409);

  // Non-host friend cannot release host's lock (403)
  const badUnlock = store.releaseLock(demo.roomCode, friendId);
  assert.ok('error' in badUnlock);
  assert.equal(badUnlock.status, 403);

  // Host releases lock cleanly
  const unlock = store.releaseLock(demo.roomCode, hostId);
  assert.ok('room' in unlock);
  assert.equal(unlock.room.session.isTurnLocked, false);
});
