import {
  formatLlmError,
  generateOpenAICompatJson,
} from './llmClient.ts';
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

export function validateConditionCardServer(
  text: string,
  card?: { type?: string; prompt?: string; matchTokens?: string[] }
): boolean {
  if (!card || !card.prompt) return false;
  const normalized = text.trim();
  const contentOnly = normalized.replace(/[\s\p{P}\p{S}]+/gu, '');
  if (contentOnly.length < 2) return false;
  if (/^\d+$/.test(contentOnly)) return false;
  if (/^(.)\1+$/.test(contentOnly)) return false;

  if (card.type === 'keyword') {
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

  if (contentOnly.length < 5) return false;
  if (Array.isArray(card.matchTokens) && card.matchTokens.length > 0) {
    return card.matchTokens.some(
      (tok) => typeof tok === 'string' && tok.length >= 1 && normalized.includes(tok)
    );
  }
  const tokens = card.prompt
    .replace(/[，。！？、：“”《》\s]/g, '')
    .match(/.{2}/g);
  if (!tokens || tokens.length === 0) return false;
  return tokens.some((tok) => normalized.includes(tok));
}

/**
 * Validates and normalizes an AI-generated dynamic condition card so malformed
 * LLM output can never break card matching or UI rendering.
 */
export function normalizeAiGeneratedCard(
  raw: unknown,
  seedSuffix: string = String(Date.now())
): ConditionCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type === 'event' ? 'event' : obj.type === 'keyword' ? 'keyword' : null;
  const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim() : '';
  if (!type || prompt.length < 2 || prompt.length > 80) return null;

  const hint =
    typeof obj.hint === 'string' && obj.hint.trim().length > 0
      ? obj.hint.trim().slice(0, 60)
      : type === 'keyword'
      ? '将这个贴合当前剧情的关键词自然融入你的行动或台词中。'
      : '在你的行动中顺势回应这场贴合当前场景的突发状况。';

  const rawTokens = Array.isArray(obj.matchTokens)
    ? obj.matchTokens
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim())
        .filter((t) => t.length >= (type === 'keyword' ? 2 : 1) && t.length <= 16)
    : [];

  // Ensure keyword cards always include the core phrase in matchTokens
  const dedupedTokens = Array.from(new Set(rawTokens)).slice(0, 6);
  if (type === 'keyword' && dedupedTokens.length === 0) {
    const core = prompt.replace(/^[一两半][盘张本个把件块串条只枚份阵句]/, '');
    if (core.length >= 2) dedupedTokens.push(core);
  }

  return {
    id: `ai-card-${seedSuffix}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: type === 'keyword' ? '必含关键词卡' : '突发环境事件',
    prompt,
    hint,
    matchTokens: dedupedTokens.length > 0 ? dedupedTokens : undefined,
  };
}

function formatHistoryContext(
  title: string,
  prologue: string,
  recentTurns: Array<{
    turnNumber: number;
    authorName: string;
    playerText: string;
    gmOutcome?: {
      roll: number;
      tierLabel: string;
      gmContinuation: string;
      criticalTwist?: string;
    };
  }>
): string {
  const tail = recentTurns.slice(-8);
  const lines = [
    `【当前故事标题】《${title || '未命名故事'}》`,
    `【房主开篇序章（世界观、时代背景与行文风格的唯一基准）】\n${prologue}`,
  ];
  if (tail.length > 0) {
    lines.push('【近期接龙剧情记录】');
    for (const t of tail) {
      lines.push(`第 ${t.turnNumber} 回合（${t.authorName}）：${t.playerText}`);
      if (t.gmOutcome) {
        lines.push(
          `[GM 掷骰 ${t.gmOutcome.roll} · ${t.gmOutcome.tierLabel}] ${t.gmOutcome.gmContinuation}${
            t.gmOutcome.criticalTwist
              ? ` 【离谱反转】${t.gmOutcome.criticalTwist}`
              : ''
          }`
        );
      }
    }
  }
  return lines.join('\n\n');
}

const STYLE_ADAPTATION_RULE =
  '【完全自由世界观适配原则】本局没有预设固定题材！你必须仔细阅读「房主开篇序章」和近期剧情，自动识别并严格贴合当前故事的真实世界观、时代背景、语言文风与基调（无论是古代武侠、修仙奇幻、硬核科幻、校园恋爱、都市日常、悬疑推理还是纯搞笑脑洞），绝对不要强行套用现代都市怪谈或无关题材的元素。';

export async function handleGmResolve(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const recentTurns = Array.isArray(payload.recentTurns)
      ? (payload.recentTurns as Array<{
          turnNumber: number;
          authorName: string;
          playerText: string;
          gmOutcome?: {
            roll: number;
            tierLabel: string;
            gmContinuation: string;
            criticalTwist?: string;
          };
        }>)
      : [];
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

    const serverCardMatched = validateConditionCardServer(
      playerText,
      conditionCard
    );
    const cardMatched =
      strictCardMatched === false ? false : serverCardMatched;

    const rawRoll = Math.max(
      1,
      Math.min(20, Number(payload.roll) || Math.floor(Math.random() * 20) + 1)
    );
    const safeRoll = cardMatched ? rawRoll : Math.max(1, rawRoll - 4);
    const { tier, tierLabel } = classifyRollServer(safeRoll);
    const inputLength = playerText.replace(/\s+/g, '').length;
    const lengthGuide =
      inputLength < 35
        ? '玩家输入非常简短，请你用 90-140 字丰富画面感与场景后果，帮故事撑起节奏。'
        : inputLength > 140
        ? '玩家已经写了较长段落，请你用 60-100 字精准接住重点并给出爽快结果，避免冗长重复。'
        : '请你用 75-120 字紧接玩家行动推进剧情后果，留出下一个接棒钩子。';

    const cardEnforcementRule = cardMatched
      ? `【系统词卡校验：已触发】玩家文本中包含了本回合条件卡「${conditionCard.prompt ?? ''}」。请你评价融入是否自然巧妙，并给出 1 句犀利点评。`
      : `【系统硬性校验：未触发词卡！（惩罚已生效：原骰 ${rawRoll} 扣除 4 点惩罚 → 最终 ${safeRoll} 点）】
玩家输入的内容（例如乱打数字、敷衍水字数或完全跑题）根本没有融入本回合条件卡「${conditionCard.prompt ?? ''}」！
你必须严格遵守以下惩罚指令：
- cardIntegrated 必须为 false；
- cardFeedback 必须当场毒舌吐槽玩家敷衍或跑题（点明没带条件卡并被扣除了判定加成），严禁无脑夸奖！
- gmContinuation 必须体现“因为无视规则/敷衍走神而触发的尴尬惩罚或倒霉后果”，严禁替玩家圆场吹捧！`;

    const contextText = formatHistoryContext(title, prologue, recentTurns);
    const nextCardPreferType = turnNumber % 3 === 0 ? 'event' : 'keyword';

    const userPrompt = `${contextText}

---
${STYLE_ADAPTATION_RULE}

【本回合待裁决行动】
执笔者：${authorName}（第 ${turnNumber} 回合）
本回合条件卡（${conditionCard.label ?? '条件卡'}）：「${conditionCard.prompt ?? ''}」
玩家写下的行动：
「${playerText}」

${cardEnforcementRule}

【系统掷骰结果】
D20 最终点数：${safeRoll} / 20（判定等级：${tierLabel}；分档：18-20大成功，11-17成功，6-10勉强过关，1-5大失败）

请你作为高自由度协作故事引擎的 AI 主持裁判，顺着当前故事的世界观与文风完成本回合裁决，并同时结合最新剧情，为下一回合动态生成 1 张高度贴合本局世界观和画风的新条件卡（建议本张优先类型：${nextCardPreferType === 'event' ? 'event 突发环境事件' : 'keyword 必含关键词卡'}，且不能与当前条件卡重复）。
严格只输出一个合法 JSON 对象（不要任何 Markdown 解释），包含以下字段：
{
  "cardIntegrated": ${cardMatched ? 'boolean（自然融入为 true，生硬胡扯为 false）' : 'false（系统硬性判定，必须为 false）'},
  "cardFeedback": "string（20-40字，风趣犀利的条件卡点评）",
  "gmContinuation": "string（${lengthGuide}）",
  "criticalTwist": ${
    tier === 'crit_fail'
      ? '"string（本回合触发1-5点大失败！必须编写55-100字贴合当前世界观、意料之外且笑点密集的离谱反转剧情）"'
      : '""（未触发大失败，必须为空字符串）'
  },
  "suggestEnding": "boolean（仅当回合数>=5且刚好到达极佳高潮/收尾点时为 true，否则 false）",
  "endingReason": "string（suggestEnding 为 true 时写1句理由，否则空字符串）",
  "nextCard": {
    "type": "keyword 或 event",
    "prompt": "若为 keyword，给出 4-10 字贴合当前世界观的具体物件/意象/概念；若为 event，给出 16-34 字贴合当前场景的突发状况",
    "hint": "15-28字简短灵感提示",
    "matchTokens": ["2到4个便于前端自动检测命中的核心词"]
  }
}`;

    const parsed = await generateOpenAICompatJson<{
      cardIntegrated?: boolean;
      cardFeedback?: string;
      gmContinuation?: string;
      criticalTwist?: string;
      suggestEnding?: boolean;
      endingReason?: string;
      nextCard?: unknown;
    }>({
      systemPrompt:
        '你是极具叙事掌控力与幽默感的中文轻跑团小说主持人（GM）。你没有任何固定题材偏见，总是严格依据房主的开篇序章和现有剧情自动适配世界观、时代背景与行文风格。坚持铁面规则：玩家认真写且融入词卡时给出精彩回馈；玩家敷衍、乱输入数字或无视词卡时必须当场毒舌吐槽并执行扣分惩罚剧情，绝不无脑夸奖。在 1-5 点大失败时制造贴合世界观且拍案叫绝的离谱反转。必须严格只输出合法 JSON 对象，全部使用简体中文。',
      userPrompt,
    });

    const finalCardIntegrated = cardMatched
      ? Boolean(parsed.cardIntegrated)
      : false;
    const nextCard = normalizeAiGeneratedCard(
      parsed.nextCard,
      `turn-${turnNumber + 1}`
    );

    return {
      status: 200,
      body: {
        roll: safeRoll,
        tier,
        tierLabel,
        cardIntegrated: finalCardIntegrated,
        cardFeedback:
          parsed.cardFeedback ||
          (finalCardIntegrated
            ? '条件卡融入自然，主持人准予放行。'
            : `敷衍跑题未触发「${conditionCard.prompt ?? ''}」，已强制扣除 4 点判定惩罚！`),
        gmContinuation:
          parsed.gmContinuation ||
          '空气短暂凝滞了一瞬，命运的天平咔哒一声歪向了意料之外的方向。',
        criticalTwist:
          tier === 'crit_fail' && parsed.criticalTwist
            ? parsed.criticalTwist
            : undefined,
        suggestEnding: Boolean(parsed.suggestEnding) && turnNumber >= 5,
        endingReason: parsed.endingReason || '',
        ...(nextCard ? { nextCard } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 主持判定失败，请稍后重试。') },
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
      ? (payload.recentTurns as Array<{
          turnNumber: number;
          authorName: string;
          playerText: string;
          gmOutcome?: {
            roll: number;
            tierLabel: string;
            gmContinuation: string;
            criticalTwist?: string;
          };
        }>)
      : [];
    const excludePrompts = Array.isArray(payload.excludePrompts)
      ? payload.excludePrompts
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .slice(-12)
      : [];
    const preferType =
      payload.preferType === 'event'
        ? 'event'
        : payload.preferType === 'keyword'
        ? 'keyword'
        : Math.random() < 0.35
        ? 'event'
        : 'keyword';

    if (!prologue.trim()) {
      return {
        status: 400,
        body: { error: '缺少故事开头内容，无法生成动态词卡。' },
      };
    }

    const contextText = formatHistoryContext(title, prologue, recentTurns);

    const parsed = await generateOpenAICompatJson<Record<string, unknown>>({
      systemPrompt:
        '你是中文轻跑团接龙的灵感词卡策划师。你必须完全根据当前故事的开头与最新剧情，量身生成高度契合其世界观、时代背景与画风的条件卡（绝不塞入出戏的无关时代道具）。必须严格只输出合法 JSON 对象。',
      userPrompt: `${contextText}

---
${STYLE_ADAPTATION_RULE}
${
  excludePrompts.length > 0
    ? `【避免重复以下已用过的词卡】\n${excludePrompts.map((p) => `- ${p}`).join('\n')}`
    : ''
}

请为下一回合生成 1 张极富创意、完全贴合当前故事画风的新条件卡（类型请选择：${
        preferType === 'event' ? 'event（突发环境事件）' : 'keyword（必含关键词卡）'
      }）。
严格输出合法 JSON 对象：
{
  "type": "${preferType}",
  "prompt": "${
    preferType === 'event'
      ? '16-34字贴合当前场景的突发环境事件或变故'
      : '4-10字贴合当前世界观的具体物件、角色或概念关键词'
  }",
  "hint": "15-28字简短有趣的灵感引导",
  "matchTokens": ["2到4个用于检测玩家是否融入该词卡的核心关键词"]
}`,
      temperature: 0.95,
      maxTokens: 450,
    });

    const card = normalizeAiGeneratedCard(parsed, `dyn-${Date.now()}`);
    if (!card) {
      return {
        status: 500,
        body: { error: '动态词卡生成格式无效，请重试。' },
      };
    }

    return {
      status: 200,
      body: { card },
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
      label?: string;
      prompt?: string;
    };

    if (!draft.trim()) {
      return {
        status: 400,
        body: { error: '请先输入想润色的草稿内容。' },
      };
    }

    const parsed = await generateOpenAICompatJson<{
      polishedText?: string;
      editNote?: string;
    }>({
      systemPrompt:
        '你是中文小说润色编辑。你会根据故事开头自动匹配对应的时代语感与行文风格，严格尊重作者原意，绝不擅自改写角色的核心决策，也不提前揭晓掷骰结果。只输出合法 JSON 对象。',
      userPrompt: `${
        prologue.trim()
          ? `【故事开篇语境（请自动贴合此文风与世界观）】\n${prologue.slice(0, 500)}\n\n`
          : ''
      }【本回合条件卡】${conditionCard.label ?? '条件卡'}：「${conditionCard.prompt ?? ''}」
【玩家原稿】
${draft}

请在不改变玩家原本的行动意图、核心情节与关键道具的前提下，贴合本故事的文风优化文字表现力、画面感与节奏，不要替玩家擅自决定最终成败。
严格输出 JSON：
{
  "polishedText": "润色后的文本",
  "editNote": "1句简短润色说明"
}`,
    });

    return {
      status: 200,
      body: {
        polishedText: parsed.polishedText || draft,
        editNote: parsed.editNote || '已优化文风与细节描写，保留原始行动意图。',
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
      ? (payload.recentTurns as Array<{
          turnNumber: number;
          authorName: string;
          playerText: string;
          gmOutcome?: {
            roll: number;
            tierLabel: string;
            gmContinuation: string;
            criticalTwist?: string;
          };
        }>)
      : [];
    const participant = (payload.participant ?? {}) as {
      name?: string;
      personaTitle?: string;
      personaPrompt?: string;
    };
    const conditionCard = (payload.conditionCard ?? {}) as {
      label?: string;
      prompt?: string;
    };

    const contextText = formatHistoryContext(title, prologue, recentTurns);

    const rolePrompt =
      mode === 'stand_in'
        ? `现在玩家「${participant.name ?? '队友'}」暂时卡壳或掉线，请你作为【AI 续写补位助手】，完全顺着当前故事的世界观、时代背景与叙事口吻，替 TA 写一段 60-110 字的接龙行动，把故事稳稳接下去，并且一定要自然融入本回合条件卡。不要提前写出掷骰结果。`
        : `现在轮到你作为客串 AI 队友「${participant.name ?? '队友'}${
            participant.personaTitle ? `（${participant.personaTitle}）` : ''
          }」接龙。
人物性格设定：${participant.personaPrompt || participant.personaTitle || '性格鲜明、反应机敏的接龙队友'}
请完全顺应当前故事的世界观与时代背景，同时鲜明展现你的性格特点，写一段 65-120 字的接龙行动与对话，推动剧情或活跃气氛，并且自然融入本回合条件卡。只写角色“做了什么、说了什么”，不要越权替 GM 写出最终掷骰结果。`;

    const parsed = await generateOpenAICompatJson<{ actionText?: string }>({
      systemPrompt:
        '你是中文轻跑团小说接龙的活跃创作者。你没有固定题材预设，会自动根据房主开头和上下文精准适配故事的真实世界观、时代用词与行文风格。文笔灵动鲜活、不油腻、不写套话，只描写角色行动与台词，留待 GM 掷骰裁决。严格只输出合法 JSON 对象。',
      userPrompt: `${contextText}

---
${STYLE_ADAPTATION_RULE}
【本回合条件卡（${conditionCard.label ?? '条件卡'}）】：「${conditionCard.prompt ?? ''}」
${rolePrompt}

严格输出 JSON：
{
  "actionText": "角色本回合行动与台词文本"
}`,
    });

    return {
      status: 200,
      body: {
        actionText: parsed.actionText || '',
      },
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 续写生成失败，请稍后重试。') },
    };
  }
}

export async function handleAiFinale(
  payload: Record<string, unknown>
): Promise<HandlerResult> {
  try {
    const title = String(payload.title ?? '未命名故事');
    const prologue = String(payload.prologue ?? '');
    const participants = Array.isArray(payload.participants)
      ? (payload.participants as Array<{
          id: string;
          name: string;
          kind: 'human' | 'ai';
          personaTitle: string;
        }>)
      : [];
    const turns = Array.isArray(payload.turns)
      ? (payload.turns as Array<{
          turnNumber: number;
          authorName: string;
          authorId: string;
          isAiStandIn?: boolean;
          conditionCard: { prompt: string };
          playerText: string;
          gmOutcome: {
            roll: number;
            tierLabel: string;
            gmContinuation: string;
            criticalTwist?: string;
          };
        }>)
      : [];

    const fullStoryLines = [
      `【原暂定书名】《${title || '未命名故事'}》`,
      `【开篇序章】${prologue}`,
      '',
      '【全部回合实录】',
      ...turns.map(
        (t) =>
          `第${t.turnNumber}回合 | 作者:${t.authorName}(id:${t.authorId})${
            t.isAiStandIn ? '[AI补位]' : ''
          } | 条件卡:${t.conditionCard.prompt}\n行动:${t.playerText}\nGM(D20=${
            t.gmOutcome.roll
          } ${t.gmOutcome.tierLabel}):${t.gmOutcome.gmContinuation}${
            t.gmOutcome.criticalTwist
              ? ` 反转:${t.gmOutcome.criticalTwist}`
              : ''
          }`
      ),
      '',
      `【全部参与成员名单（必须为名单里的每一位都颁发专属奖项，包含 AI 队友）】`,
      ...participants.map(
        (p) =>
          `- id: ${p.id} | 名称: ${p.name} | 身份: ${
            p.kind === 'ai' ? 'AI 队友' : '真人玩家'
          } | 定位: ${p.personaTitle}`
      ),
    ];

    const parsed = await generateOpenAICompatJson<{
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
        '你是妙语连珠的文学脱口秀颁奖司仪，擅长根据故事真实走向与世界观精准复盘跑团小说里的名场面、大失败翻车现场与队友骚操作。评语辛辣好玩但温暖有梗，绝不冒犯。必须严格只输出合法 JSON 对象。',
      userPrompt: `${fullStoryLines.join('\n')}

---
故事现在正式完结收官！请你通读全文，为这场自由创作跑团接龙主持一场「AI 离谱颁奖礼」（如果原书名是“未命名故事”，请务必起一个极其传神又带梗的新书名），严格输出如下 JSON 结构：
{
  "absurdTitle": "8-18字离谱新书名（不带书名号）",
  "subtitle": "12-26字腰封推荐语",
  "plotSummary": "120-200字剧情神总结",
  "climaxNote": "1句话总结收尾高潮或转折点",
  "iconicQuotes": [
    { "speaker": "角色名", "quote": "金句内容", "context": "名场面背景" }
  ],
  "awards": [
    {
      "participantId": "原成员id",
      "participantName": "原成员名称",
      "awardTitle": "4-8字专属搞笑称号",
      "roastCommentary": "40-75字精准又友好的毒舌评语",
      "highlightQuote": "1句代表名场面金句"
    }
  ]
}`,
      maxTokens: 2000,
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
          '在关键时刻保持了深不可测的沉默，以极高的情绪稳定性见证了整场事故的发生。',
        highlightQuote:
          found?.highlightQuote || '“别看我，剧情自己长腿跑了。”',
        turnsCount: pTurns.length,
        avgRoll,
      };
    });

    return {
      status: 200,
      body: {
        absurdTitle: parsed.absurdTitle || `${title}：离谱收官版`,
        subtitle: parsed.subtitle || '一场从第一颗骰子就开始失控的文学实验',
        plotSummary:
          parsed.plotSummary ||
          '众人齐心协力，把一个自由脑洞写成了不可思议的奇谭。',
        climaxNote:
          parsed.climaxNote || '故事在最出人意料的瞬间戛然而止，余味悠长。',
        iconicQuotes: Array.isArray(parsed.iconicQuotes)
          ? parsed.iconicQuotes
          : [],
        awards: enrichedAwards,
        generatedAt: new Date().toISOString(),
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
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .map((n) => n.trim())
          .slice(0, 24)
      : [];

    const contextHint = prologue
      ? `【当前故事开头参考（可贴合此世界观与氛围，也可制造有趣的反差感）】\n${prologue.slice(
          0,
          700
        )}`
      : '【当前尚未填写故事开头】请完全自由发散脑洞，不局限于程序员风格，古今中外、烟火日常、奇幻脑洞、离谱反差感皆可！';

    const avoidRule =
      existingNames.length > 0
        ? `【严禁与以下已有角色重名或雷同】${existingNames.join('、')}`
        : '';

    const parsed = await generateOpenAICompatJson<Record<string, unknown>>({
      systemPrompt:
        '你是极具网感与人物塑造功底的中文角色策划师。你擅长一次性发明有记忆点、接地气或反差萌十足的中文角色名，以及一句鲜活好玩的性格与说话风格设定（不局限于程序员，可以是物业大爷、熬夜架构师、嘴硬江湖郎中、爱记账的猫咖老板等任何好玩人设）。必须严格只输出合法 JSON 对象。',
      userPrompt: `${contextHint}
${avoidRule}

请随机生成一个鲜活有趣、让人一眼记住的 AI 协作成员设定（名字 2-5 个中文字，性格人设 14-42 字的一句话，要具体有画面感、拒绝假大空）。
严格只输出合法 JSON 对象：
{
  "name": "有记忆点的中文角色名",
  "personality": "一句鲜活有趣的性格与说话风格设定"
}`,
      temperature: 1.0,
      maxTokens: 220,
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
      body: normalized,
    };
  } catch (err: unknown) {
    return {
      status: 500,
      body: { error: formatLlmError(err, 'AI 随机生成队友失败，请稍后重试。') },
    };
  }
}

