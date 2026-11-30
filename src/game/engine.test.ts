import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRoll,
  rollD20,
  countCharacters,
  drawConditionCard,
  validateConditionCard,
  checkEnvEventBonus,
  getNextTurnIndex,
  removeParticipantFromQueue,
  computeSessionStats,
  exportNovelText,
} from './engine';
import { UNIVERSAL_CONDITION_CARD_DECK } from '../data/presets';
import type { ConditionCard, Participant, StorySession } from '../types/story';

test('classifyRoll categorizes all 4 D20 bands accurately (1-5, 6-10, 11-17, 18-20)', () => {
  assert.equal(classifyRoll(1).tier, 'crit_fail');
  assert.equal(classifyRoll(5).tier, 'crit_fail');
  assert.equal(classifyRoll(6).tier, 'partial');
  assert.equal(classifyRoll(10).tier, 'partial');
  assert.equal(classifyRoll(11).tier, 'success');
  assert.equal(classifyRoll(17).tier, 'success');
  assert.equal(classifyRoll(18).tier, 'crit_success');
  assert.equal(classifyRoll(20).tier, 'crit_success');
});

test('rollD20 bounds output strictly within 1..20', () => {
  assert.equal(rollD20(() => 0), 1);
  assert.equal(rollD20(() => 0.9999), 20);
  assert.equal(rollD20(() => 0.5), 11);
});

test('drawConditionCard avoids repeats until deck is exhausted', () => {
  const deck: ConditionCard[] = [
    { id: 'c1', type: 'keyword', label: '必含关键词卡', prompt: '炒饭', hint: '' },
    { id: 'c2', type: 'event', label: '突发环境事件卡', prompt: '停电三秒', hint: '' },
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

test('validateConditionCard strictly enforces keyword cards and never penalizes non-gibberish EnvEvent turns', () => {
  const keywordCard: ConditionCard = {
    id: 'k1',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '生锈铁锁',
    hint: '',
    matchTokens: ['生锈铁锁', '铁锁'],
  };
  assert.equal(validateConditionCard('111', keywordCard), false);
  assert.equal(validateConditionCard('啊啊啊', keywordCard), false);
  assert.equal(validateConditionCard('我默默转身走出大门。', keywordCard), false);
  assert.equal(validateConditionCard('我抡起门上那把生锈铁锁砸了过去。', keywordCard), true);
  assert.equal(validateConditionCard('他随手把铁锁塞进兜里。', keywordCard), true);

  const eventCard: ConditionCard = {
    id: 'e1',
    type: 'event',
    label: '突发环境事件',
    prompt: '全场灯光突然熄灭三秒，再亮起时多出了一把陌生的红伞',
    hint: '',
    matchTokens: ['红伞'],
  };
  // Gibberish still fails
  assert.equal(validateConditionCard('111', eventCard), false);
  assert.equal(validateConditionCard('aaa', eventCard), false);
  // Normal prose passes EnvEvent without requiring exact verbatim sentence repetition
  assert.equal(validateConditionCard('我继续喝水假装什么都没发生。', eventCard), true);
  assert.equal(checkEnvEventBonus('我继续喝水假装什么都没发生。', eventCard), false);
  // Optional bonus token detected cleanly
  assert.equal(validateConditionCard('我顺手把门口那把红伞踢到墙角。', eventCard), true);
  assert.equal(checkEnvEventBonus('我顺手把门口那把红伞踢到墙角。', eventCard), true);
});

test('all universal condition cards are strictly 2-5 char Assert keywords (no random between-turn W/EnvEvent)', () => {
  assert.ok(UNIVERSAL_CONDITION_CARD_DECK.length >= 10);
  const evCards = UNIVERSAL_CONDITION_CARD_DECK.filter((c) => c.type === 'event');
  assert.equal(evCards.length, 0);
  for (const card of UNIVERSAL_CONDITION_CARD_DECK) {
    assert.equal(card.type, 'keyword');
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

test('computeSessionStats and exportNovelText produce accurate totals and formats', () => {
  const card: ConditionCard = {
    id: 'c1',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一枚来历不明的旧硬币',
    hint: '',
    matchTokens: ['旧硬币', '硬币'],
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
          roll: 3,
          tier: 'crit_fail',
          tierLabel: '大失败',
          cardIntegrated: true,
          cardFeedback: '自然融入了红伞。',
          gmContinuation: '红伞刚撑开，伞骨竟然啪地断成两截。',
          criticalTwist: '伞里掉出一张写着“本月房租未缴”的催款单，鬼影当场替你尴尬。',
        },
        createdAt: '2026-11-27T00:00:00.000Z',
      },
    ],
    endingSuggested: { active: false, reason: '', dismissed: false },
    finale: null,
  };

  const stats = computeSessionStats(session.prologue, session.turns);
  assert.equal(stats.turnCount, 1);
  assert.equal(stats.averageRoll, 3);
  assert.equal(stats.critFailCount, 1);
  assert.ok(stats.totalWords > 40);

  const pureNovel = exportNovelText(session, false);
  const fullLog = exportNovelText(session, true);
  assert.equal(pureNovel.includes('AI 主持判定'), false);
  assert.equal(fullLog.includes('AI 主持判定：D20 = 3'), true);
});
