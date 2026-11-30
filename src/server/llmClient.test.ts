import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearReasoningEffortCache,
  extractJsonObjectString,
  generateOpenAICompatJson,
  generateOpenAICompatJsonWithUsage,
  mergeTokenUsage,
  normalizeBaseUrl,
  resolveLlmConfig,
} from './llmClient.ts';
import {
  collectRecentKeywords,
  condenseKeywordAssert,
  isDuplicateKeyword,
  normalizeAiGeneratedCard,
  normalizeCompactKeywordCard,
  normalizeRandomTeammate,
  sanitizeHostFeedback,
  validateConditionCardServer,
} from './gmHandlers.ts';
import {
  buildDenoisedStoryContext,
  formatDenoisedTurn,
  shouldRefreshRollingSummary,
} from './contextWindow.ts';
import { RoomStore, sanitizeRoomCode } from './roomStore.ts';
import {
  formatDefectAwardTag,
  formatLogcatRollBadge,
  formatParticipantFilename,
  formatTokenHeapLabel,
  normalizeRoomCodeInput,
  pickLocalRandomTeammate,
} from '../utils/ideFormat.ts';
import {
  DEFAULT_FREEFORM_GENRE_ID,
  DEFAULT_FREEFORM_GENRE_NAME,
  UNIVERSAL_CONDITION_CARD_DECK,
} from '../data/presets.ts';
import type { StorySession } from '../types/story.ts';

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

test('validateConditionCardServer enforces keyword matching and never exact-matches EnvEvent sentences', () => {
  const kwCard = {
    type: 'keyword',
    prompt: '凉炒饭',
    matchTokens: ['凉炒饭', '炒饭'],
  };
  assert.equal(validateConditionCardServer('111', kwCard), false);
  assert.equal(validateConditionCardServer('我转身离开了房间', kwCard), false);
  assert.equal(validateConditionCardServer('我端出一盘炒饭', kwCard), true);

  const evCard = {
    type: 'event',
    prompt: '楼道感应灯忽然全灭，黑暗里响起拖鞋踢踏声',
    matchTokens: ['感应灯'],
  };
  assert.equal(validateConditionCardServer('111', evCard), false);
  assert.equal(validateConditionCardServer('我假装镇定继续低头刷手机。', evCard), true);
});

test('condenseKeywordAssert enforces strict 2-5 char concrete terms and rejects uncondensable sentences', () => {
  assert.equal(condenseKeywordAssert('生锈铁锁'), '生锈铁锁');
  assert.equal(condenseKeywordAssert('一把生锈铁锁'), '生锈铁锁');
  assert.equal(condenseKeywordAssert('一枚缺了角的玉佩', ['玉佩']), '玉佩');
  assert.equal(
    condenseKeywordAssert('全场灯光突然熄灭三秒，空气里飘来怪味', []),
    null
  );
});

test('sanitizeHostFeedback strips exclamation marks and enforces concise <=15 char deadpan length', () => {
  assert.equal(sanitizeHostFeedback('接得不错！平实！', '已结算。'), '接得不错。平实。');
  const clamped = sanitizeHostFeedback(
    '这是一句故意写得非常非常长超过十五个字的废话点评！',
    '已结算。'
  );
  assert.ok(clamped.length <= 15, `Expected <=15 chars, got ${clamped.length}: ${clamped}`);
  assert.equal(clamped.includes('！'), false);
  assert.equal(clamped.includes('!'), false);
});

test('normalizeAiGeneratedCard condenses keywords to 2-5 chars, keeps 1 bonus token on events, and rejects full-sentence keywords', () => {
  const validKw = normalizeAiGeneratedCard(
    {
      type: 'keyword',
      prompt: '一枚缺了角的玉佩',
      hint: '把玉佩融入你的行动中。',
      matchTokens: ['玉佩', '缺了角'],
    },
    'test1'
  );
  assert.ok(validKw);
  assert.equal(validKw.type, 'keyword');
  assert.equal(validKw.label, '必含关键词卡');
  assert.equal(validKw.prompt, '玉佩');
  assert.ok(validKw.prompt.length >= 2 && validKw.prompt.length <= 5);
  assert.equal(
    validateConditionCardServer('我摸出怀里那枚玉佩拍在案上。', validKw),
    true
  );

  const rejectedLongKw = normalizeAiGeneratedCard(
    {
      type: 'keyword',
      prompt: '窗外突然下起暴雨并且楼下保安吹响了哨子',
      matchTokens: [],
    },
    'test-bad-kw'
  );
  assert.equal(rejectedLongKw, null);

  const validEv = normalizeAiGeneratedCard(
    {
      type: 'event',
      prompt: '飞船舷窗外突然飘过一头发光的鲸鱼',
      matchTokens: ['鲸鱼', '舷窗'],
    },
    'test2'
  );
  assert.ok(validEv);
  assert.equal(validEv.type, 'event');
  assert.equal(validEv.label, '突发环境事件');
  assert.deepEqual(validEv.matchTokens, ['鲸鱼']);

  assert.equal(normalizeAiGeneratedCard({ type: 'invalid', prompt: 'x' }), null);
  assert.equal(normalizeAiGeneratedCard(null), null);
});

test('RoomStore enforces atomic turn lock and prevents simultaneous hijacking', () => {
  const store = new RoomStore();
  const freeformSession: StorySession = {
    roomCode: 'FREE88',
    title: '未命名故事',
    genreId: DEFAULT_FREEFORM_GENRE_ID,
    genreName: DEFAULT_FREEFORM_GENRE_NAME,
    toneGuide: '',
    prologue: '星港三号泊位飘着一阵焦糖烤栗子的香味。',
    participants: [
      {
        id: 'human-host',
        name: '陈墨',
        kind: 'human',
        isHost: true,
        personaTitle: '房主',
        styleTag: '房主',
        accentHex: '#E53E3E',
      },
    ],
    currentTurnIndex: 0,
    activeViewerId: 'human-host',
    isTurnLocked: false,
    lockedById: null,
    activeCard: UNIVERSAL_CONDITION_CARD_DECK[0],
    usedCardIds: [UNIVERSAL_CONDITION_CARD_DECK[0].id],
    turns: [],
    endingSuggested: { active: false, reason: '', dismissed: false },
    finale: null,
  };
  store.createOrUpsertRoom(freeformSession);

  const joined = store.joinRoom(freeformSession.roomCode, '周明');
  assert.ok('participant' in joined);
  const friendId = joined.participant.id;

  // Host (current turn index 0) acquires lock cleanly
  const hostId = freeformSession.participants[0].id;
  const lock1 = store.acquireLock(freeformSession.roomCode, hostId);
  assert.ok('room' in lock1);
  assert.equal(lock1.room.session.isTurnLocked, true);
  assert.equal(lock1.room.session.lockedById, hostId);

  // Another player attempting to acquire lock gets 409 Conflict
  const lockConflict = store.acquireLock(freeformSession.roomCode, friendId);
  assert.ok('error' in lockConflict);
  assert.equal(lockConflict.status, 409);

  // Non-host friend cannot release host's lock (403)
  const badUnlock = store.releaseLock(freeformSession.roomCode, friendId);
  assert.ok('error' in badUnlock);
  assert.equal(badUnlock.status, 403);

  // Host releases lock cleanly
  const unlock = store.releaseLock(freeformSession.roomCode, hostId);
  assert.ok('room' in unlock);
  assert.equal(unlock.room.session.isTurnLocked, false);
});

test('normalizeRandomTeammate validates LLM payload and rejects malformed shapes', () => {
  const ok = normalizeRandomTeammate({
    name: ' 王大爷 ',
    personality: '满脑子阴谋论的物业保安大爷，手里永远拎着保温杯。',
  });
  assert.deepEqual(ok, {
    name: '王大爷',
    personality: '满脑子阴谋论的物业保安大爷，手里永远拎着保温杯。',
  });
  assert.equal(normalizeRandomTeammate({ name: '', personality: '太短' }), null);
  assert.equal(normalizeRandomTeammate(null), null);
});

test('Android Studio IDE formatting helpers render authentic Logcat, filenames, defect tags, and branch codes', () => {
  assert.equal(
    formatLogcatRollBadge(20, 'crit_success').line,
    'I/DiceEngine [20/20 PASS - CRITICAL]'
  );
  assert.equal(
    formatLogcatRollBadge(14, 'success').line,
    'I/DiceEngine [14/20 OK]'
  );
  assert.equal(
    formatLogcatRollBadge(8, 'partial').line,
    'W/DiceEngine [8/20 WARN]'
  );
  assert.equal(
    formatLogcatRollBadge(2, 'crit_fail').line,
    'E/FATAL EXCEPTION [2/20 CRASH]'
  );

  assert.equal(
    formatParticipantFilename({ name: '陈墨', kind: 'human', isHost: true }, 0),
    'qa_陈墨.kt'
  );
  assert.equal(
    formatParticipantFilename({ name: '王大爷', kind: 'ai' }, 1),
    'bot_王大爷.kt'
  );
  assert.equal(
    formatParticipantFilename({ name: '周明', kind: 'human' }, 2),
    'dev_周明.kt'
  );

  assert.equal(formatDefectAwardTag('甩锅大师', 0), '[P0-甩锅大师]');
  assert.equal(formatDefectAwardTag('强行圆场', 1), '[WontFix-强行圆场]');
  assert.equal(formatDefectAwardTag('[P0-已格式化]', 2), '[P0-已格式化]');

  assert.equal(normalizeRoomCodeInput('room/ab12cd'), 'AB12CD');
  assert.equal(sanitizeRoomCode('room/ab12cd'), 'AB12CD');

  const fallback = pickLocalRandomTeammate(['老陈', '王大爷'], '林小满');
  assert.ok(fallback.name && fallback.personality.length >= 10);
  assert.notEqual(fallback.name, '老陈');
  assert.notEqual(fallback.name, '王大爷');
  assert.notEqual(fallback.name, '林小满');

  assert.equal(formatTokenHeapLabel(840, 1420), 'Heap: 840 / 1.4k tok');
  assert.equal(formatTokenHeapLabel(1460, 12840), 'Heap: 1.5k / 12.8k tok');
});

test('generateOpenAICompatJsonWithUsage sends reasoning_effort low, never thinking_budget, auto-downgrades on HTTP 400, and parses usage', async () => {
  clearReasoningEffortCache();
  const sentPayloads: Array<Record<string, unknown>> = [];

  const mockFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const parsedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    sentPayloads.push(parsedBody);
    // Simulate a third-party OpenAI-compatible provider rejecting reasoning_effort with HTTP 400
    if ('reasoning_effort' in parsedBody) {
      return new Response(
        JSON.stringify({ error: { message: 'Unknown parameter: reasoning_effort' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"ok":true}' } }],
        usage: { prompt_tokens: 320, completion_tokens: 110, total_tokens: 430 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const cfg = {
    baseUrl: 'https://compat-no-reasoning.example/v1',
    apiKey: 'sk-key',
    model: 'third-party-chat',
  };

  const first = await generateOpenAICompatJsonWithUsage<{ ok: boolean }>(
    { systemPrompt: 's', userPrompt: 'u', maxTokens: 550 },
    { config: cfg, fetchImpl: mockFetch }
  );

  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[0].reasoning_effort, 'low');
  assert.equal('thinking_budget' in sentPayloads[0], false);
  assert.equal('reasoning_effort' in sentPayloads[1], false);
  assert.deepEqual(first.data, { ok: true });
  assert.deepEqual(first.usage, {
    promptTokens: 320,
    completionTokens: 110,
    totalTokens: 430,
  });

  // Second request to same model skips reasoning_effort immediately (1 call, no 400)
  await generateOpenAICompatJsonWithUsage<{ ok: boolean }>(
    { systemPrompt: 's', userPrompt: 'u2', maxTokens: 80 },
    { config: cfg, fetchImpl: mockFetch }
  );
  assert.equal(sentPayloads.length, 3);
  assert.equal('reasoning_effort' in sentPayloads[2], false);
  assert.deepEqual(
    mergeTokenUsage(first.usage, { promptTokens: 80, completionTokens: 20, totalTokens: 100 }),
    { promptTokens: 400, completionTokens: 130, totalTokens: 530 }
  );
});

test('denoised sliding-window context strips comments/dice/card logs and rolling summary refreshes only after >10 turns every 6 turns', () => {
  const turns = Array.from({ length: 12 }, (_, idx) => ({
    turnNumber: idx + 1,
    authorName: `玩家${idx + 1}`,
    playerText: `第${idx + 1}步动作`,
    gmOutcome: {
      roll: idx === 11 ? 3 : 15,
      tier: idx === 11 ? 'crit_fail' : 'success',
      comment: '绝不应出现的短评噪音',
      expansion: `第${idx + 1}段白描`,
      twist: idx === 11 ? '第12回合大失败突发' : '',
      gmContinuation: `第${idx + 1}段白描`,
    },
  }));

  const oneDenoised = formatDenoisedTurn(turns[0]);
  assert.equal(oneDenoised.includes('绝不应出现的短评噪音'), false);
  assert.equal(oneDenoised.includes('15'), false);
  assert.equal(oneDenoised.includes('第1步动作'), true);
  assert.equal(oneDenoised.includes('第1段白描'), true);

  const ctx = buildDenoisedStoryContext({
    title: '测试长篇',
    prologue: '故事从走廊尽头开始。',
    recentTurns: turns,
    rollingSummary: '前四回合众人摸黑进屋。',
    rollingSummaryThroughTurn: 4,
  });
  // Prologue + summary + last 8 turns (turns 5..12), excluding turns 1..4
  assert.equal(ctx.includes('故事从走廊尽头开始'), true);
  assert.equal(ctx.includes('前四回合众人摸黑进屋'), true);
  assert.equal(ctx.includes('第4步动作'), false);
  assert.equal(ctx.includes('第5步动作'), true);
  assert.equal(ctx.includes('第12步动作'), true);
  assert.equal(ctx.includes('突发：第12回合大失败突发'), true);
  assert.equal(ctx.includes('绝不应出现的短评噪音'), false);

  // Rolling summary cadence checks
  assert.equal(shouldRefreshRollingSummary(10, 0).shouldRefresh, false);
  assert.deepEqual(shouldRefreshRollingSummary(11, 0), {
    shouldRefresh: true,
    targetThroughTurn: 3,
  });
  // Should NOT refresh every turn (turns 12..16 skipped)
  assert.equal(shouldRefreshRollingSummary(12, 3).shouldRefresh, false);
  assert.equal(shouldRefreshRollingSummary(16, 3).shouldRefresh, false);
  // Refreshes after stride of 6 turns (turn 17 -> target 9, delta 6)
  assert.deepEqual(shouldRefreshRollingSummary(17, 3), {
    shouldRefresh: true,
    targetThroughTurn: 9,
  });

  // Compact string nextCard normalization
  const compact = normalizeCompactKeywordCard('速溶咖啡', 't2');
  assert.ok(compact);
  assert.equal(compact.type, 'keyword');
  assert.equal(compact.prompt, '速溶咖啡');
  assert.equal(normalizeCompactKeywordCard('这是一整句非常长的环境描述，不能当词卡'), null);
});

test('collectRecentKeywords gathers last 8 turns plus current card and isDuplicateKeyword catches exact and core-overlap repeats', () => {
  const tenTurns = Array.from({ length: 10 }, (_, idx) => ({
    turnNumber: idx + 1,
    authorName: '测试员',
    playerText: `动作${idx + 1}`,
    conditionCard: {
      type: 'keyword',
      prompt: `词卡${idx + 1}`,
    },
    gmOutcome: {
      roll: 12,
      tier: 'success',
      gmContinuation: '画面。',
    },
  }));

  const recent = collectRecentKeywords(tenTurns, '保温杯', 8);
  assert.equal(recent.includes('词卡1'), false);
  assert.equal(recent.includes('词卡2'), false);
  assert.equal(recent.includes('词卡3'), true);
  assert.equal(recent.includes('词卡10'), true);
  assert.equal(recent.includes('保温杯'), true);
  assert.equal(recent.length, 9);

  // Exact match, whitespace, and 2+ char core overlap
  assert.equal(isDuplicateKeyword('保温杯', recent), true);
  assert.equal(isDuplicateKeyword(' 保温杯 ', recent), true);
  assert.equal(isDuplicateKeyword('旧保温杯', recent), true);
  assert.equal(isDuplicateKeyword('硬币', ['旧硬币', '工牌']), true);
  assert.equal(isDuplicateKeyword('充电线', recent), false);
});


