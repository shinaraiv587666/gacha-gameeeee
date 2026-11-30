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
      : '可选灵感提示，想用就用，不用完全不受影响。';

  const dedupedTokens = Array.from(
    new Set([finalPrompt, ...rawTokens.filter((t) => t.length <= 5)])
  ).slice(0, 4);

  return {
    id: `ai-card-${seedSuffix}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'keyword',
    label: '可选灵感词',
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
 * Normalizes a compact string ("旧硬币") OR legacy object into a strict 2-5 char inspiration word.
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
      label: '可选灵感词',
      prompt: condensed,
      hint: '可选灵感提示，想用就用，不用完全不受影响。',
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

    if (!playerText.trim()) {
      return {
        status: 400,
        body: { error: '请先输入本回合的接龙内容。' },
      };
    }

    // 1. Refresh rolling summary ONLY when >10 turns and stride >= 6 (non-blocking fallback)
    const summaryState = await maybeRefreshRollingSummary({
      title,
      prologue,
      recentTurns,
      existingSummary,
      existingSummaryThroughTurn,
    });

    // 2. Build denoised sliding-window context (prologue + rolling summary + last 8 turns)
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
        ? '25~45字白描补镜'
        : inputLen <= 30
        ? '20~40字白描补镜'
        : '仅1句15~35字白描特写，宁短勿水';

    const recentUsedKeywords = collectRecentKeywords(
      recentTurns,
      conditionCard.prompt,
      8
    );

    // 3. Single lean POST /chat/completions call returning strictly 3 compact fields (maxTokens: 320)
    const { data: parsed, usage: mainUsage } =
      await generateOpenAICompatJsonWithUsage<{
        comment?: string;
        expansion?: string;
        nextCard?: unknown;
        cardFeedback?: string;
        gmContinuation?: string;
      }>({
        systemPrompt:
          '你是@RuntimeEngine，严格贴合故事开篇画风，输出3字段JSON。铁律：1.comment<=15字，专门用冷幽默吐槽当下剧情走向或角色离谱操作，禁感叹号，严禁提及任何词卡或灵感词；2.expansion(15~45字)紧接玩家原文连贯阅读，做“零复述·无缝白描补镜”：严禁复述、改写或同义替换玩家已写的任何动作/神态/台词，绝对禁止把玩家直接对话转述成间接引语（如严禁把喊话改写成“冲里头喊了一声”）；只用干净克制的白描补充同一瞬间的环境声响、空间质感、光线落点、已有衣物道具的细微状态或短暂沉默停顿，绝不干涉或推动剧情方向，严禁编造新设定/线索/物品/角色/台词，禁华丽修辞、内心剖析、网文套话及生理剖析词(指腹/虎口/指节/喉结/锁骨/肌腱/腕骨/耳廓/瞳孔)；3.nextCard给1个2~5字贴合当前场景的新可选灵感词，严禁与禁重列表重复或近义重合。只输出合法JSON。',
        userPrompt: `${contextText}

---
【本回合原文】${authorName}：${playerText}
【补镜长度】${expLenSpec}（紧接原文之后，零复述、不转述台词、不推进剧情）${
          recentUsedKeywords.length > 0
            ? `\n【nextCard禁重(近8回合)】${recentUsedKeywords.join('、')}`
            : ''
        }

仅输出3字段JSON：
{"comment":"<=15字冷幽默吐槽剧情或操作","expansion":"${expLenSpec}","nextCard":"2~5字全新灵感词"}`,
        temperature: 0.8,
        maxTokens: 320,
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

    const finalComment = sanitizeHostFeedback(
      parsed.comment || parsed.cardFeedback || '',
      '这步走得透着一股淡定。'
    );

    const rawExpansion = (parsed.expansion || parsed.gmContinuation || '').trim();
    const finalExpansion =
      rawExpansion || '空气安静了两秒，走廊尽头的灯管发出轻微电流声。';

    return {
      status: 200,
      body: {
        // Silent backward-compatible fields for existing Supabase JSONB schema (no SQL migration)
        roll: 0,
        tier: 'success',
        tierLabel: '',
        cardIntegrated: true,
        comment: finalComment,
        expansion: finalExpansion,
        twist: '',
        cardFeedback: finalComment,
        gmContinuation: finalExpansion,
        criticalTwist: '',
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
        '中文小说润色编辑。贴合开篇文风优化表达，保留原意，不擅自推进剧情。仅输出JSON：{"polishedText":"...","editNote":"<=15字说明"}。',
      userPrompt: `${
        prologue.trim() ? `开篇：${prologue.slice(0, 300)}\n` : ''
      }${conditionCard.prompt ? `可选灵感词：「${conditionCard.prompt}」\n` : ''}原稿：${draft}`,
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

    const cardLine = conditionCard.prompt
      ? `可选灵感词：「${conditionCard.prompt}」（顺手可带，不强求）`
      : '自由接龙，顺势推进即可。';

    const { data: parsed, usage } = await generateOpenAICompatJsonWithUsage<{
      actionText?: string;
    }>({
      systemPrompt:
        '你是和朋友摸鱼接龙的真实人类玩家，贴合当前画风。口语自然、简短（30~70字）、带冷幽默包袱；禁尬演和网文动作（猛虎落地势/滑铲/嘴角勾起/眼神骤冷/深吸一口气）。仅输出JSON：{"actionText":"..."}。',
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

    const participantLines = participants.map((p) => {
      const count = turns.filter((t) => t.authorId === p.id).length;
      return `- id:${p.id} | ${p.name} (${p.kind === 'ai' ? 'AI' : '真人'}·${p.personaTitle}·共${count}回合)`;
    });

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
        '毒舌测试复盘主持，纯粹根据各位成员的真实发言内容、发言回合数与脑洞走向生成风趣克制的复盘报告与缺陷标签评定，不提及任何骰子或点数。必须为名单中每位成员颁发奖项。仅输出合法JSON。',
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
      return {
        participantId: p.id,
        participantName: p.name,
        participantKind: p.kind,
        awardTitle: found?.awardTitle || '全场神秘吃瓜王',
        roastCommentary:
          found?.roastCommentary ||
          '在关键时刻保持了极高情绪稳定性，完整见证了整场脑洞事故。',
        highlightQuote:
          found?.highlightQuote || '“别看我，剧情自己长腿跑了。”',
        turnsCount: pTurns.length,
        avgRoll: null,
      };
    });

    const cleanAbsurdTitle = (parsed.absurdTitle || '')
      .trim()
      .replace(/^[《「"'“]+|[》」"'”]+$/g, '');

    return {
      status: 200,
      body: {
        absurdTitle: cleanAbsurdTitle || `${title}：收官版`,
        subtitle: parsed.subtitle || '一场脑洞一路狂奔的多人接龙复盘',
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
