import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countCharacters,
  drawConditionCard,
  getNextTurnIndex,
  removeParticipantFromQueue,
  computeSessionStats,
  exportNovelText,
} from './engine';
import { UNIVERSAL_CONDITION_CARD_DECK } from '../data/presets';
import type { ConditionCard, Participant, StorySession } from '../types/story';

test('drawConditionCard avoids repeats until deck is exhausted', () => {
  const deck: ConditionCard[] = [
    { id: 'c1', type: 'keyword', label: '可选灵感词', prompt: '炒饭', hint: '' },
    { id: 'c2', type: 'keyword', label: '可选灵感词', prompt: '旧硬币', hint: '' },
  ];
  const first = drawConditionCard(deck, [], () => 0);
  assert.equal(first.card.id, 'c1');
  assert.deepEqual(first.nextUsedIds, ['c1']);

  const second = drawConditionCard(deck, first.nextUsedIds, () => 0);
  assert.equal(second.card.id, 'c2');
  assert.deepEqual(second.nextUsedIds, ['c1', 'c2']);

  const third = drawConditionCard(deck, second.nextUsedIds, () => 0);
  assert.equal(third.card.id, 'c1');
  assert.deepEqual(third.nextUsedIds, ['c1']);
});

test('all universal inspiration cards are strictly 2-5 char optional keywords (zero EnvEvent)', () => {
  assert.ok(UNIVERSAL_CONDITION_CARD_DECK.length >= 10);
  const evCards = UNIVERSAL_CONDITION_CARD_DECK.filter((c) => c.type === 'event');
  assert.equal(evCards.length, 0);
  for (const card of UNIVERSAL_CONDITION_CARD_DECK) {
    assert.equal(card.type, 'keyword');
    assert.equal(card.label, '可选灵感词');
    assert.ok(
      card.prompt.length >= 2 && card.prompt.length <= 5,
      `Keyword "${card.prompt}" should be 2-5 chars`
    );
    assert.equal(/[，。！？、；：]/.test(card.prompt), false);
  }
});

test('countCharacters excludes whitespace and counts Chinese & Latin chars', () => {
  assert.equal(countCharacters('我 推开门，\n走了进去。'), 10);
});

test('getNextTurnIndex wraps cleanly around participant queue', () => {
  const roster: Participant[] = [
    { id: 'p1', name: '房主', kind: 'human', isHost: true, personaTitle: '主笔', styleTag: '房主', accentHex: '#E53E3E' },
    { id: 'p2', name: '自定义队友', kind: 'ai', personaTitle: '吐槽役', styleTag: 'AI', accentHex: '#10B981' },
  ];
  assert.equal(getNextTurnIndex(roster, 0), 1);
  assert.equal(getNextTurnIndex(roster, 1), 0);
});

test('removeParticipantFromQueue protects host and adjusts currentTurnIndex', () => {
  const roster: Participant[] = [
    { id: 'host', name: '我', kind: 'human', isHost: true, personaTitle: '房主', styleTag: '房主', accentHex: '#E53E3E' },
    { id: 'u2', name: '好友A', kind: 'human', personaTitle: '好友', styleTag: '玩家', accentHex: '#3B82F6' },
    { id: 'ai1', name: '自定义AI', kind: 'ai', personaTitle: '理性派', styleTag: 'AI', accentHex: '#10B981' },
  ];
  const hostAttempt = removeParticipantFromQueue(roster, 0, 'host');
  assert.equal(hostAttempt.removed, false);

  const removeMiddle = removeParticipantFromQueue(roster, 2, 'u2');
  assert.equal(removeMiddle.removed, true);
  assert.equal(removeMiddle.participants.length, 2);
  assert.equal(removeMiddle.currentTurnIndex, 1);
});

test('computeSessionStats and exportNovelText produce accurate totals without D20 or twist artifacts', () => {
  const card: ConditionCard = {
    id: 'c1',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '旧硬币',
    hint: '',
    matchTokens: ['旧硬币'],
  };
  const session: StorySession = {
    roomCode: 'AB12CD',
    title: '未命名故事',
    genreId: 'freeform',
    genreName: '自由创作',
    toneGuide: '',
    prologue: '高塔顶端飘落了一片带着墨香的羽毛。',
    participants: [
      { id: 'host', name: '我', kind: 'human', isHost: true, personaTitle: '房主', styleTag: '房主', accentHex: '#E53E3E' },
    ],
    currentTurnIndex: 0,
    activeViewerId: 'host',
    isTurnLocked: false,
    lockedById: null,
    activeCard: card,
    usedCardIds: ['c1'],
    turns: [
      {
        id: 't1',
        turnNumber: 1,
        authorId: 'host',
        authorName: '我',
        authorKind: 'human',
        authorPersona: '房主',
        conditionCard: card,
        playerText: '我抄起门边的红伞挡在胸前。',
        gmOutcome: {
          roll: 0,
          tier: 'success',
          tierLabel: '',
          cardIntegrated: true,
          comment: '这防备姿态挺专业。',
          expansion: '走廊顶灯闪了一下，雨点敲在玻璃窗上。',
          twist: '',
          cardFeedback: '这防备姿态挺专业。',
          gmContinuation: '走廊顶灯闪了一下，雨点敲在玻璃窗上。',
        },
        createdAt: '2026-11-27T00:00:00.000Z',
      },
    ],
    endingSuggested: { active: false, reason: '', dismissed: false },
    finale: null,
  };

  const stats = computeSessionStats(session.prologue, session.turns);
  assert.equal(stats.turnCount, 1);
  assert.equal(stats.avgCharsPerTurn, countCharacters('我抄起门边的红伞挡在胸前。'));
  assert.ok(stats.totalWords > 40);

  const pureNovel = exportNovelText(session, false);
  const fullLog = exportNovelText(session, true);
  assert.equal(pureNovel.includes('@RuntimeEngine'), false);
  assert.equal(pureNovel.includes('D20'), false);
  assert.equal(fullLog.includes('[@RuntimeEngine] 这防备姿态挺专业。'), true);
  assert.equal(fullLog.includes('D20'), false);
  assert.equal(fullLog.includes('大失败'), false);
});
