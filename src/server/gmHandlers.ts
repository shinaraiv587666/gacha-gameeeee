import {
  formatLlmError,
  generateOpenAICompatJsonWithUsage,
  mergeTokenUsage,
  type LlmTokenUsage,
} from './llmClient.ts';
import {
  buildDenoisedStoryContext,
  buildSummaryDeltaTurns,
  MAX_SUMMARY_CHARS,
  shouldRefreshRollingSummary,
  type ContextTurnLike,
} from './contextWindow.ts';
import type { ConditionCard } from '../types/story.ts';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export function classifyRollServer(roll: number): {
  tier: 'crit_fail' | 'partial' | 'success' | 'crit_success';
  tierLabel: string;
} {
  if (roll <= 5) return { tier: 'crit_fail', tierLabel: '大失败' };
  if (roll <= 10) return { tier: 'partial', tierLabel: '勉强过关' };
  if (roll <= 17) return { tier: 'success', tierLabel: '成功' };
  return { tier: 'crit_success', tierLabel: '大成功' };
}

export function isGibberishServer(text: string): boolean {
  const normalized = text.trim();
  const contentOnly = normalized.replace(/[\s\p{P}\p{S}]+/gu, '');
  if (contentOnly.length < 2) return true;
  if (/^\d+$/.test(contentOnly)) return true;
  if (/^(.)\1+$/.test(contentOnly)) return true;
  return false;
}

export function validateConditionCardServer(
  text: string,
  card?: { type?: string; prompt?: string; matchTokens?: string[] }
): boolean {
  if (!card || !card.prompt) return false;
  if (isGibberishServer(text)) return false;

  // Legacy EnvEvent cards are scene prompts only — never exact-sentence penalized
  if (card.type === 'event') {
    return true;
  }

  const normalized = text.trim();
  if (normalized.includes(card.prompt)) return true;
  const core = card.prompt.replace(/^[一两半][盘张本个把件块串条只枚份阵句]/, '');
  if (core.length >= 2 && normalized.includes(core)) return true;
  if (Array.isArray(card.matchTokens) && card.matchTokens.length > 0) {
    return card.matchTokens.some(
      (tok) =>
        typeof tok === 'string' && tok.length >= 2 && normalized.includes(tok)
    );
  }
  const afterDe = core.split('的').pop() ?? '';
  if (afterDe.length >= 2 && normalized.includes(afterDe)) return true;
  return false;
}

/**
 * Condenses an AI-produced keyword prompt to a strict 2-5 character concrete term.
 * Rejects full sentences so Assert cards never force awkward verbatim repetition.
 */
export function condenseKeywordAssert(
  rawPrompt: string,
  matchTokens: string[] = []
): string | null {
  const clean = rawPrompt.trim().replace(/[「」『』《》“”"'`]/g, '');
  const hasSentencePunct = /[，。！？、；：]/.test(clean);

  if (!hasSentencePunct && clean.length >= 2 && clean.length <= 5) {
    return clean;
  }

  // Strip leading measure word (e.g. 一把生锈铁锁 -> 生锈铁锁)
  const stripped = clean.replace(
    /^[一两三半这那][盘张本个把件块串条只枚份阵句位双对]/,
    ''
  );
  if (
    !/[，。！？、；：]/.test(stripped) &&
    stripped.length >= 2 &&
    stripped.length <= 5
  ) {
    return stripped;
  }

  // Try extracting noun phrase after 的
  const afterDe = stripped.split('的').pop()?.trim() ?? '';
  if (
    !/[，。！？、；：]/.test(afterDe) &&
    afterDe.length >= 2 &&
    afterDe.length <= 5
  ) {
    return afterDe;
  }

  // Try picking the cleanest 2-5 char matchToken
  const goodToken = matchTokens.find(
    (t) => !/[，。！？、；：]/.test(t) && t.length >= 2 && t.length <= 5
  );
  if (goodToken) {
    return goodToken;
  }

  return null;
}

/**
 * Strips exclamation marks and clamps GM short feedback to a deadpan <= 15 chars.
 */
export function sanitizeHostFeedback(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[！!]+/g, '。')
    .replace(/。+/g, '。')
    .replace(/^["'「]+|["'」]+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.length > 15
    ? `${cleaned.slice(0, 14).replace(/[，,、；：。]$/, '')}。`
    : cleaned;
}

/**
 * Validates and normalizes an AI-generated dynamic condition card (object form)
 * so malformed LLM output can never break card matching or UI rendering.
 */
export function normalizeAiGeneratedCard(
  raw: unknown,
  seedSuffix: string = String(Date.now())
): ConditionCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type =
    obj.type === 'event' ? 'event' : obj.type === 'keyword' ? 'keyword' : null;
  const rawPrompt = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  if (!type || rawPrompt.length < 2 || rawPrompt.length > 80) return null;

  const rawTokens = Array.isArray(obj.matchTokens)
    ? obj.matchTokens
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && t.length <= 6)
    : [];

  let finalPrompt = rawPrompt;
  if (type === 'keyword') {
    const condensed = condenseKeywordAssert(rawPrompt, rawTokens);
    if (!condensed) return null;
    finalPrompt = condensed;
  }

  const hint =
    typeof obj.hint === 'string' && obj.hint.trim().length > 0
      ? obj.hint.trim().slice(0, 50)
      : type === 'keyword'
      ? '自然带入这个词即可。'
      : '场景背景提示，顺势接戏即可，无需复读原文。';

  const dedupedTokens =
    type === 'keyword'
      ? Array.from(
          new Set([finalPrompt, ...rawTokens.filter((t) => t.length <= 5)])
        ).slice(0, 4)
      : rawTokens.filter((t) => t.length >= 2 && t.length <= 4).slice(0, 1);

  return {
    id: `ai-card-${seedSuffix}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: type === 'keyword' ? '必含关键词卡' : '突发环境事件',
    prompt: finalPrompt,
    hint,
    matchTokens: dedupedTokens.length > 0 ? dedupedTokens : undefined,
  };
}

export interface TurnWithCardLike extends ContextTurnLike {
  conditionCard?: {
    type?: string;
    prompt?: string;
  };
}

/**
 * Collects unique non-empty keyword prompts from the last N turns plus the current turn.
 */
export function collectRecentKeywords(
  recentTurns: TurnWithCardLike[],
  currentCardPrompt?: string,
  limit: number = 8
): string[] {
  const windowTurns = recentTurns.slice(-Math.max(1, limit));
  const collected: string[] = [];
  const seen = new Set<string>();

  for (const turn of windowTurns) {
    const prompt =
      typeof turn.conditionCard?.prompt === 'string'
        ? turn.conditionCard.prompt.trim()
        : '';
    if (prompt && !seen.has(prompt)) {
      seen.add(prompt);
      collected.push(prompt);
    }
  }

  const current =
    typeof currentCardPrompt === 'string' ? currentCardPrompt.trim() : '';
  if (current && !seen.has(current)) {
    seen.add(current);
    collected.push(current);
  }

  return collected;
}

/**
 * Returns true if candidate duplicates or strongly overlaps any blocked keyword
 * (exact match, or substring containment for 2+ char cores such as "旧硬币" vs "硬币").
 */
export function isDuplicateKeyword(
  candidate: string,
  blockedKeywords: string[]
): boolean {
  const normCandidate = candidate.trim();
  if (!normCandidate) return true;
  for (const rawBlocked of blockedKeywords) {
    const blocked = rawBlocked.trim();
    if (!blocked) continue;
    if (normCandidate === blocked) return true;
    const shorter =
      normCandidate.length <= blocked.length ? normCandidate : blocked;
    const longer =
      normCandidate.length > blocked.length ? normCandidate : blocked;
    if (shorter.length >= 2 && longer.includes(shorter)) {
      return true;
    }
  }
  return false;
}

/**
 * Normalizes a compact string ("旧硬币") OR legacy object into a strict 2-5 char keyword card.
 */
export function normalizeCompactKeywordCard(
  raw: unknown,
  seedSuffix: string = String(Date.now())
): ConditionCard | null {
  if (typeof raw === 'string') {
    const condensed = condenseKeywordAssert(raw);
    if (!condensed) return null;
    return {
      id: `ai-card-${seedSuffix}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'keyword',
      label: '必含关键词卡',
      prompt: condensed,
      hint: '自然带入这个词即可。',
      matchTokens: [condensed],
    };
  }
  const objCard = normalizeAiGeneratedCard(raw, seedSuffix);
  return objCard && objCard.type === 'keyword' ? objCard : null;
}

/**
 * Incrementally compresses older turns outside the 8-turn sliding window into a
 * <=200-char objective rolling summary (only triggered when >10 turns, every 6 turns).
 * Graceful fallback: never throws or blocks turn settlement.
 */
async function maybeRefreshRollingSummary(params: {
  title: string;
  prologue: string;
  recentTurns: ContextTurnLike[];
  existingSummary: string;
  existingSummaryThroughTurn: number;
}): Promise<{
  summary: string;
  throughTurn: number;
  usage?: LlmTokenUsage;
}> {
  const decision = shouldRefreshRollingSummary(
    params.recentTurns.length,
    params.existingSummaryThroughTurn
  );
  if (!decision.shouldRefresh) {
    return {
      summary: params.existingSummary,
      throughTurn: params.existingSummaryThroughTurn,
    };
  }

  const deltaText = buildSummaryDeltaTurns(
    params.recentTurns,
    params.existingSummaryThroughTurn,
    decision.targetThroughTurn
  );
  if (!deltaText.trim()) {
    return {
      summary: params.existingSummary,
      throughTurn: params.existingSummaryThroughTurn,
    };
  }

  try {
    const res = await generateOpenAICompatJsonWithUsage<{ summary?: string }>({
      systemPrompt:
        '客观剧情压缩器。将旧摘要与新增回合合并为<=180字的客观前情摘要，只保留人物、地点、关键物品与已发生事实，无点评无修辞。仅输出JSON：{"summary":"..."}。',
      userPrompt: `${
        params.existingSummary
          ? `旧摘要：${params.existingSummary}\n\n`
          : `开篇：${params.prologue.slice(0, 260)}\n\n`
      }新增待压缩回合：\n${deltaText}`,
      temperature: 0.3,
      maxTokens: 260,
      reasoningEffort: 'low',
    });

    const nextSummary = (res.data.summary || '')
      .trim()
      .slice(0, MAX_SUMMARY_CHARS);
    if (nextSummary) {
      return {
        summary: nextSummary,
        throughTurn: decision.targetThroughTurn,
        usage: res.usage,
      };
    }
    return {
      summary: params.existingSummary,
      throughTurn: params.existingSummaryThroughTurn,
      usage: res.usage,
    };
  } catch {
    // Non-fatal: fall back cleanly to sliding window truncation
    return {
      summary: params.existingSummary,
      throughTurn: params.existingSummaryThroughTurn,
    };
  }
}

export async function handleGmResolve(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const recentTurns = Array.isArray(payload.recentTurns)
      ? (payload.recentTurns as TurnWithCardLike[])
      : [];
    const existingSummary =
      typeof payload.rollingSummary === 'string'
        ? payload.rollingSummary.trim()
        : '';
    const existingSummaryThroughTurn = Math.max(
      0,
      Number(payload.rollingSummaryThroughTurn) || 0
    );
    const authorName = String(payload.authorName ?? '玩家');
    const playerText =
      typeof payload.playerText === 'string' ? payload.playerText : '';
    const conditionCard = (payload.conditionCard ?? {}) as {
      type?: string;
      label?: string;
      prompt?: string;
      matchTokens?: string[];
    };
    const turnNumber = Number(payload.turnNumber) || 1;
    const strictCardMatched = payload.strictCardMatched;

    if (!playerText.trim()) {
      return {
        status: 400,
        body: { error: '请先输入本回合的角色行动内容。' },
      };
    }

    // 1. Local card validation + D20 roll calculation BEFORE calling LLM
    const isEventCard = conditionCard.type === 'event';
    const isGibberish = isGibberishServer(playerText);
    const serverCardMatched = validateConditionCardServer(
      playerText,
      conditionCard
    );
    const cardMatched = isEventCard
      ? !isGibberish
      : strictCardMatched === false
      ? false
      : serverCardMatched;

    const rawRoll = Math.max(
      1,
      Math.min(20, Number(payload.roll) || Math.floor(Math.random() * 20) + 1)
    );
    const safeRoll = cardMatched ? rawRoll : Math.max(1, rawRoll - 4);
    const { tier, tierLabel } = classifyRollServer(safeRoll);
    const isCritFail = tier === 'crit_fail';

    // 2. Refresh rolling summary ONLY when >10 turns and stride >= 6 (non-blocking fallback)
    const summaryState = await maybeRefreshRollingSummary({
      title,
      prologue,
      recentTurns,
      existingSummary,
      existingSummaryThroughTurn,
    });

    // 3. Build denoised sliding-window context (prologue + rolling summary + last 8 turns)
    const contextText = buildDenoisedStoryContext({
      title,
      prologue,
      recentTurns,
      rollingSummary: summaryState.summary,
      rollingSummaryThroughTurn: summaryState.throughTurn,
    });

    const inputLen = playerText.replace(/\s+/g, '').length;
    const expLenSpec =
      inputLen <= 12
        ? '30~50字白描特写'
        : inputLen <= 30
        ? '20~40字精炼特写'
        : '仅1句15~35字画面特写，宁短勿水';

    const recentUsedKeywords = collectRecentKeywords(
      recentTurns,
      conditionCard.prompt,
      8
    );

    const twistSpec = isCritFail
      ? `大失败(${safeRoll}/20)：twist写50~90字，紧贴当前画风与场景，用克制白描写出意外但合逻辑的突发事件或剧情急转弯并把锅留给下家，禁玄幻言情跳戏；expansion绝不提前剧透twist。`
      : `常规(${safeRoll}/20)：twist必须为空字符串""。`;

    // 4. Single lean POST /chat/completions call returning strictly 4 compact fields
    const { data: parsed, usage: mainUsage } =
      await generateOpenAICompatJsonWithUsage<{
        comment?: string;
        expansion?: string;
        twist?: string;
        nextCard?: unknown;
        cardFeedback?: string;
        gmContinuation?: string;
        criticalTwist?: string;
      }>({
        systemPrompt:
          '你是@RuntimeEngine，严格贴合故事开篇画风，输出4字段JSON。铁律：1.comment<=15字，专门用冷幽默吐槽当下剧情走向或角色离谱操作，禁感叹号；彻底禁止提及词卡/关键词是否命中或漏词，严禁“光顾着…把…忘了”“连…都忘了”等套话；2.expansion紧接玩家原文连贯阅读，做“零复述·无缝特写补镜”：严禁复述、改写、同义替换玩家已写的任何动作/神态/台词，绝对禁止把玩家直接对话转述成间接引语（如严禁把喊话改写成“冲里头喊了一声”）；只用干净白描补同一瞬间玩家没写到的周边切镜（环境声响、空间静止或压迫感、光线落点、衣物或已有道具的细微状态、短暂沉默停顿），严禁推进剧情、编造新设定/线索/物品/角色/台词，禁华丽修辞、内心剖析、网文套话及生理剖析词(指腹/虎口/指节/喉结/锁骨/肌腱/腕骨/耳廓/瞳孔)；3.twist仅1~5点大失败时写50~90字合逻辑突发急转弯，6~20点必须为""；4.nextCard给1个2~5字贴合当前画风的新具体词，严禁与禁重列表重复或近义重合。只输出合法JSON。',
        userPrompt: `${contextText}

---
【本回合原文】${authorName}：${playerText}
【补镜长度】${expLenSpec}（紧接原文之后，零复述、不转述台词）
【判定】${twistSpec}${
          recentUsedKeywords.length > 0
            ? `\n【nextCard禁重(近8回合)】${recentUsedKeywords.join('、')}`
            : ''
        }

仅输出4字段JSON：
{"comment":"<=15字冷幽默吐槽剧情或操作","expansion":"${expLenSpec}","twist":${
          isCritFail ? '"50~90字大失败突发反转"' : '""'
        },"nextCard":"2~5字全新具体词"}`,
        temperature: 0.8,
        maxTokens: 550,
        reasoningEffort: 'low',
      });

    const totalUsage = mergeTokenUsage(summaryState.usage, mainUsage);

    const candidateNextCard = normalizeCompactKeywordCard(
      parsed.nextCard,
      `turn-${turnNumber + 1}`
    );
    const nextCard =
      candidateNextCard &&
      !isDuplicateKeyword(candidateNextCard.prompt, recentUsedKeywords)
        ? candidateNextCard
        : null;

    const fallbackComment = isCritFail
      ? '这一步踩进坑里了。'
      : '这操作透着一股淡定。';

    const finalComment = sanitizeHostFeedback(
      parsed.comment || parsed.cardFeedback || '',
      fallbackComment
    );

    const rawExpansion = (parsed.expansion || parsed.gmContinuation || '').trim();
    const finalExpansion =
      rawExpansion || '空气安静了两秒，走廊尽头的灯管发出轻微电流声。';

    const rawTwist = (parsed.twist || parsed.criticalTwist || '').trim();
    const finalTwist = isCritFail && rawTwist ? rawTwist : '';

    return {
      status: 200,
      body: {
        roll: safeRoll,
        tier,
        tierLabel,
        cardIntegrated: cardMatched,
        comment: finalComment,
        expansion: finalExpansion,
        twist: finalTwist,
        cardFeedback: finalComment,
        gmContinuation: finalExpansion,
        criticalTwist: finalTwist || undefined,
        suggestEnding: false,
        endingReason: '',
        ...(nextCard ? { nextCard } : {}),
        ...(summaryState.summary
          ? {
              rollingSummary: summaryState.summary,
              rollingSummaryThroughTurn: summaryState.throughTurn,
            }
          : {}),
        ...(totalUsage ? { usage: totalUsage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, '结算引擎请求失败，请稍后重试。') },
    };
  }
}

export async function handleAiConditionCard(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const recentTurns = Array.isArray(payload.recentTurns)
      ? (payload.recentTurns as TurnWithCardLike[])
      : [];
    const rollingSummary =
      typeof payload.rollingSummary === 'string' ? payload.rollingSummary : '';
    const rollingSummaryThroughTurn =
      Number(payload.rollingSummaryThroughTurn) || 0;
    const excludePrompts = Array.isArray(payload.excludePrompts)
      ? payload.excludePrompts
          .filter(
            (p): p is string => typeof p === 'string' && p.trim().length > 0
          )
          .slice(-10)
      : [];
    const blockedKeywords = Array.from(
      new Set([
        ...collectRecentKeywords(recentTurns, undefined, 8),
        ...excludePrompts.map((p) => p.trim()),
      ])
    );

    if (!prologue.trim()) {
      return {
        status: 400,
        body: { error: '缺少故事开头内容，无法生成动态词卡。' },
      };
    }

    const contextText = buildDenoisedStoryContext({
      title,
      prologue,
      recentTurns,
      rollingSummary,
      rollingSummaryThroughTurn,
      windowSize: 4,
    });

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<{
      card?: unknown;
      prompt?: unknown;
    }>({
      systemPrompt:
        '贴合当前故事画风，生成1个2~5字的具体名词、物件或动作短语（禁长句和修饰语，严禁与禁重列表重复）。仅输出JSON：{"card":"2~5字词"}。',
      userPrompt: `${contextText}${
        blockedKeywords.length > 0
          ? `\n禁重：${blockedKeywords.join('、')}`
          : ''
      }\n输出JSON：{"card":"2~5字具体词"}`,
      temperature: 0.9,
      maxTokens: 80,
      reasoningEffort: 'low',
    });

    const card = normalizeCompactKeywordCard(
      parsed.card ?? parsed.prompt ?? parsed,
      `dyn-${Date.now()}`
    );
    if (!card || isDuplicateKeyword(card.prompt, blockedKeywords)) {
      return {
        status: 500,
        body: { error: '动态词卡生成格式无效或与近期词卡重复，请重试。' },
      };
    }

    return {
      status: 200,
      body: {
        card,
        ...(usage ? { usage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 动态词卡生成失败，请稍后重试。') },
    };
  }
}

export async function handleAiPolish(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const draft = typeof payload.draft === 'string' ? payload.draft : '';
    const prologue = typeof payload.prologue === 'string' ? payload.prologue : '';
    const conditionCard = (payload.conditionCard ?? {}) as {
      prompt?: string;
    };

    if (!draft.trim()) {
      return {
        status: 400,
        body: { error: '请先输入想润色的草稿内容。' },
      };
    }

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<{
      polishedText?: string;
      editNote?: string;
    }>({
      systemPrompt:
        '中文小说润色编辑。贴合开篇文风优化表达，保留原意与关键词，不擅自决定成败。仅输出JSON：{"polishedText":"...","editNote":"<=15字说明"}。',
      userPrompt: `${
        prologue.trim() ? `开篇：${prologue.slice(0, 300)}\n` : ''
      }关键词：「${conditionCard.prompt ?? ''}」\n原稿：${draft}`,
      maxTokens: 320,
      reasoningEffort: 'low',
    });

    return {
      status: 200,
      body: {
        polishedText: parsed.polishedText || draft,
        editNote: parsed.editNote || '已优化措辞，保留原意图。',
        ...(usage ? { usage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 润色失败，请稍后重试。') },
    };
  }
}

export async function handleAiTeammateTurn(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const mode = payload.mode === 'stand_in' ? 'stand_in' : 'teammate';
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const recentTurns = Array.isArray(payload.recentTurns)
      ? (payload.recentTurns as ContextTurnLike[])
      : [];
    const rollingSummary =
      typeof payload.rollingSummary === 'string' ? payload.rollingSummary : '';
    const rollingSummaryThroughTurn =
      Number(payload.rollingSummaryThroughTurn) || 0;
    const participant = (payload.participant ?? {}) as {
      name?: string;
      personaTitle?: string;
      personaPrompt?: string;
    };
    const conditionCard = (payload.conditionCard ?? {}) as {
      type?: string;
      prompt?: string;
    };

    const contextText = buildDenoisedStoryContext({
      title,
      prologue,
      recentTurns,
      rollingSummary,
      rollingSummaryThroughTurn,
    });

    const roleLine =
      mode === 'stand_in'
        ? `替「${participant.name ?? '队友'}」随手接一棒。`
        : `以「${participant.name ?? '队友'}」身份接龙（人设：${
            participant.personaPrompt || participant.personaTitle || '有梗真人'
          }）。`;

    const cardLine =
      conditionCard.type === 'event'
        ? `现场背景：${conditionCard.prompt ?? ''}（禁复读原文，自然接反应即可）`
        : `必含词：「${conditionCard.prompt ?? ''}」（随口自然带出）`;

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<{
      actionText?: string;
    }>({
      systemPrompt:
        '你是和朋友摸鱼接龙的真实人类玩家，贴合当前画风。口语自然、简短（30~70字）、带冷幽默包袱；禁尬演和网文动作（猛虎落地势/滑铲/嘴角勾起/眼神骤冷/深吸一口气），不写最终成败。仅输出JSON：{"actionText":"..."}。',
      userPrompt: `${contextText}\n---\n${roleLine}\n${cardLine}`,
      maxTokens: 180,
      reasoningEffort: 'low',
    });

    return {
      status: 200,
      body: {
        actionText: parsed.actionText || '',
        ...(usage ? { usage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'Auto-Complete 生成失败，请稍后重试。') },
    };
  }
}

export async function handleAiFinale(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const rollingSummary =
      typeof payload.rollingSummary === 'string' ? payload.rollingSummary : '';
    const rollingSummaryThroughTurn =
      Number(payload.rollingSummaryThroughTurn) || 0;
    const participants = Array.isArray(payload.participants)
      ? (payload.participants as Array<{
          id: string;
          name: string;
          kind: 'human' | 'ai';
          personaTitle: string;
        }>)
      : [];
    const turns = Array.isArray(payload.turns)
      ? (payload.turns as Array<
          ContextTurnLike & {
            authorId: string;
            isAiStandIn?: boolean;
            gmOutcome: {
              roll: number;
              tierLabel: string;
              expansion?: string;
              gmContinuation: string;
              twist?: string;
              criticalTwist?: string;
            };
          }
        >)
      : [];

    const storyContext = buildDenoisedStoryContext({
      title,
      prologue,
      recentTurns: turns,
      rollingSummary,
      rollingSummaryThroughTurn,
      windowSize: 16,
    });

    const participantLines = participants.map(
      (p) =>
        `- id:${p.id} | ${p.name} (${p.kind === 'ai' ? 'AI' : '真人'}·${p.personaTitle})`
    );

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<{
      absurdTitle?: string;
      subtitle?: string;
      plotSummary?: string;
      climaxNote?: string;
      iconicQuotes?: Array<{
        speaker: string;
        quote: string;
        context: string;
      }>;
      awards?: Array<{
        participantId?: string;
        participantName?: string;
        awardTitle?: string;
        roastCommentary?: string;
        highlightQuote?: string;
      }>;
    }>({
      systemPrompt:
        '脱口秀颁奖司仪，精准复盘接龙名场面与大失败翻车，风趣克制不冒犯。必须为名单中每位成员颁发奖项。仅输出合法JSON。',
      userPrompt: `${storyContext}

成员名单：
${participantLines.join('\n')}

输出JSON：
{"absurdTitle":"8-16字新书名","subtitle":"12-24字推荐语","plotSummary":"100-180字剧情总结","climaxNote":"1句高潮总结","iconicQuotes":[{"speaker":"角色","quote":"金句","context":"背景"}],"awards":[{"participantId":"原id","participantName":"原名","awardTitle":"4-8字称号","roastCommentary":"35-65字评语","highlightQuote":"1句金句"}]}`,
      maxTokens: 1400,
      reasoningEffort: 'low',
    });

    const enrichedAwards = participants.map((p) => {
      const found = (parsed.awards ?? []).find(
        (a) => a.participantId === p.id || a.participantName === p.name
      );
      const pTurns = turns.filter((t) => t.authorId === p.id);
      const avgRoll =
        pTurns.length > 0
          ? Math.round(
              (pTurns.reduce((acc, t) => acc + t.gmOutcome.roll, 0) /
                pTurns.length) *
                10
            ) / 10
          : null;
      return {
        participantId: p.id,
        participantName: p.name,
        participantKind: p.kind,
        awardTitle: found?.awardTitle || '全场神秘吃瓜王',
        roastCommentary:
          found?.roastCommentary ||
          '在关键时刻保持了极高情绪稳定性，完整见证了整场事故。',
        highlightQuote:
          found?.highlightQuote || '“别看我，剧情自己长腿跑了。”',
        turnsCount: pTurns.length,
        avgRoll,
      };
    });

    return {
      status: 200,
      body: {
        absurdTitle: parsed.absurdTitle || `${title}：收官版`,
        subtitle: parsed.subtitle || '一场从第一颗骰子开始失控的接龙实验',
        plotSummary:
          parsed.plotSummary ||
          '众人齐心协力，把一个自由脑洞写成了意想不到的故事。',
        climaxNote:
          parsed.climaxNote || '故事在出人意料的节点戛然而止。',
        iconicQuotes: Array.isArray(parsed.iconicQuotes)
          ? parsed.iconicQuotes
          : [],
        awards: enrichedAwards,
        generatedAt: new Date().toISOString(),
        ...(usage ? { usage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, '复盘报告生成失败，请稍后重试。') },
    };
  }
}

export function normalizeRandomTeammate(
  raw: unknown
): { name: string; personality: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 16) : '';
  const personality =
    typeof obj.personality === 'string'
      ? obj.personality.trim().slice(0, 80)
      : '';
  if (name.length < 1 || personality.length < 4) return null;
  return { name, personality };
}

export async function handleAiRandomTeammate(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const prologue =
      typeof payload.prologue === 'string' ? payload.prologue.trim() : '';
    const existingNames = Array.isArray(payload.existingNames)
      ? payload.existingNames
          .filter(
            (n): n is string => typeof n === 'string' && n.trim().length > 0
          )
          .map((n) => n.trim())
          .slice(0, 20)
      : [];

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<
      Record<string, unknown>
    >({
      systemPrompt:
        '中文角色策划师。生成1个有记忆点、接地气或反差萌的角色名（2-5字）和一句鲜活人设（14-38字，具体有画面感）。仅输出JSON：{"name":"...","personality":"..."}。',
      userPrompt: `${
        prologue ? `开篇参考：${prologue.slice(0, 320)}\n` : '自由发散题材。\n'
      }${
        existingNames.length > 0 ? `禁重名：${existingNames.join('、')}\n` : ''
      }输出JSON：{"name":"2-5字名","personality":"14-38字人设"}`,
      temperature: 1.0,
      maxTokens: 180,
      reasoningEffort: 'low',
    });

    const normalized = normalizeRandomTeammate(parsed);
    if (!normalized) {
      return {
        status: 500,
        body: { error: 'AI 生成角色格式无效，请重试。' },
      };
    }

    return {
      status: 200,
      body: {
        ...normalized,
        ...(usage ? { usage } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 随机生成队友失败，请稍后重试。') },
    };
  }
}
