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

  // W/EnvEvent is a background scene prompt only — NEVER enforce full-sentence string matching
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
  const stripped = clean.replace(/^[一两三半这那][盘张本个把件块串条只枚份阵句位双对]/, '');
  if (!/[，。！？、；：]/.test(stripped) && stripped.length >= 2 && stripped.length <= 5) {
    return stripped;
  }

  // Try extracting noun phrase after 的
  const afterDe = stripped.split('的').pop()?.trim() ?? '';
  if (!/[，。！？、；：]/.test(afterDe) && afterDe.length >= 2 && afterDe.length <= 5) {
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
      ? Array.from(new Set([finalPrompt, ...rawTokens.filter((t) => t.length <= 5)])).slice(0, 4)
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
      comment?: string;
      expansion?: string;
      twist?: string;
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
        const expText = t.gmOutcome.expansion || t.gmOutcome.gmContinuation;
        const twistText = t.gmOutcome.twist || t.gmOutcome.criticalTwist;
        lines.push(
          `[画面扩写] ${expText}${
            twistText
              ? `\n[大失败反转 · Roll ${t.gmOutcome.roll}] ${twistText}`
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
            comment?: string;
            expansion?: string;
            twist?: string;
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

    const isEventCard = conditionCard.type === 'event';
    const isGibberish = isGibberishServer(playerText);
    const serverCardMatched = validateConditionCardServer(
      playerText,
      conditionCard
    );
    // EnvEvent NEVER triggers exact-sentence mismatch penalties (unless pure gibberish like "111")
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
    const inputLength = playerText.replace(/\s+/g, '').length;
    const expansionRange =
      inputLength <= 25
        ? '30~50 字（玩家写得短，扩写必须更精炼，宁缺毋滥）'
        : inputLength <= 60
        ? '45~65 字（贴合玩家篇幅，简练白描）'
        : '55~80 字（短句分明，不冗长）';

    const recentExpansionNotes = recentTurns
      .slice(-2)
      .map((t) => t.gmOutcome?.expansion || t.gmOutcome?.gmContinuation || '')
      .filter(Boolean);
    const antiRepeatNote =
      recentExpansionNotes.length > 0
        ? `【防重复提醒】前两回合已写过的画面细节（如已反复描过的旧道具/角落物件）本回合严禁再拿出来凑字数，除非玩家本回合明确再次提及。`
        : '';

    const cardEnforcementRule = isEventCard
      ? cardMatched
        ? `【场景背景提示】当前背景为「${conditionCard.prompt ?? ''}」，无需精确匹配，按玩家本回合动作自然评价与白描即可。`
        : `【无效敷衍输入（已扣 4 点 → ${safeRoll} 点）】玩家提交了纯数字或乱码。cardIntegrated 必须为 false；comment 用 <=15 字带冷幽默吐槽其敷衍（不要机械说“未包含关键词扣四点”）；expansion 用 30~45 字平实白描原地停顿的画面。`
      : cardMatched
      ? `【关键词 Assert 校验：已命中「${conditionCard.prompt ?? ''}」】comment 用 <=15 字、带一点冷幽默点评玩家这句接龙的切入点或脑洞，克制不尬夸。`
      : `【关键词 Assert 校验：未命中「${conditionCard.prompt ?? ''}」（原骰 ${rawRoll} 扣 4 点 → 最终 ${safeRoll} 点）】
- cardIntegrated 必须为 false；
- comment 严格 <=15 字，用一点冷幽默点出玩家跑偏或漏带词的切入点（例如“思路挺野，就是忘带暗号了。”），绝对禁止机械复读“未包含关键词扣四点”或“未含某词扣四点”；
- expansion 仍严格忠实于玩家原文进行白描扩写，不借机乱加新设定或惩罚剧情（若触发 1~5 点大失败，才把突发反转放在 twist 里）。`;

    const twistInstruction = isCritFail
      ? `【大失败专属：必须生成 twist（最终点数 ${safeRoll}/20，落入 1~5 点大失败区间）】
- 在独立字段 "twist" 中写 50~90 字：紧贴当前故事的世界观与当下场景，用克制利落的白描写出一个“意料之外但合乎逻辑”的突发事件或剧情急转弯，打破当前局面，把锅精准甩给下一位接棒的玩家。
- 严禁跳戏乱入玄幻、修仙、灵异或霸总言情等网文套路；严禁夸张搞笑腔。
- 注意：expansion 与 twist 严格职责分离——expansion 只忠实扩写玩家动作本身（不提前剧透反转），twist 才负责在骰子落地大失败后引爆突发事件。`
      : `【非大失败（最终点数 ${safeRoll}/20，落入 6~20 点正常区间）】
- 独立字段 "twist" 必须严格为空字符串 ""，绝对禁止生成任何突发事件或剧情反转！`;

    const contextText = formatHistoryContext(title, prologue, recentTurns);

    const userPrompt = `${contextText}

---
${STYLE_ADAPTATION_RULE}

【本回合待处理内容】
作者：${authorName}（第 ${turnNumber} 回合）
本回合必含关键词 Assert：「${conditionCard.prompt ?? ''}」
玩家原文：
「${playerText}」

${cardEnforcementRule}

【D20 掷骰判定（服务端已结算）】
最终点数：${safeRoll} / 20（档位：${tierLabel}）
${twistInstruction}

【解耦字段文风铁律（必须逐条遵守）】
1. comment（主持人评价，第 1 层）：
   - 严格 15 字以内，克制、带一点冷幽默，点评玩家这句接龙的切入点或脑洞。
   - 禁用感叹号（！）和油腻夸夸词（如“丝滑”“满分”“拉满”“太绝了”）。
   - 严禁机械复读“未包含关键词扣四点”“关键词已命中”等模板废话。
2. expansion（自然活人感白描扩写，第 2 层）：
   - 绝对忠实于玩家本回合输入，严禁决定或推动剧情方向，严禁新增玩家未提及的设定、物品、线索、角色或新台词，严禁推进时间线或制造悬念（禁用“就在这时”“突然”“门外传来”等句式）。
   - 篇幅灵活控制：${expansionRange}。
   - 自然、有活人感的白描：短句为主，写具体动作、日常姿态、光线与声响；禁用华丽形容词、比喻/拟人/排比、内心剖析和网文套话。
   - **严禁生硬的生理/解剖词汇**（禁用：指腹、虎口、指节、喉结、锁骨、肌腱、腕骨、耳廓、瞳孔、肩胛骨、颧骨、筋脉、掌纹；改用日常口语词汇如手、手指、手腕、肩膀、杯边、袖口）。
   - ${antiRepeatNote || '严禁重复堆砌无意义的道具细节。'}
3. twist（仅大失败 1~5 点生成，第 4 层）：
   - 若点数 6~20：必须为 ""。
   - 若点数 1~5：50~90 字克制利落的白描，写紧贴当前世界观与场景的意外突发事件/剧情急转弯，打破局面并把锅留给下家，禁网文玄幻/言情跳戏。
4. nextCard（下一回合词卡）：
   - 固定为 keyword 类型（已关闭随机环境事件卡），prompt 必须严格是 2~5 字贴合当前画风的具体名词或短语（禁长句），且不要与本回合及前几回合重复。

严格只输出一个合法 JSON 对象（不要 Markdown 代码块外文字）：
{
  "cardIntegrated": ${cardMatched ? 'true' : 'false'},
  "comment": "string（严格<=15字，克制冷幽默点评切入点/脑洞，禁感叹号与机械复读扣分话术）",
  "expansion": "string（${expansionRange}，自然活人感白描，短句，禁生理/解剖词汇，禁新增物品/线索/台词/悬念，不推动剧情）",
  "twist": ${
    isCritFail
      ? '"string（大失败专属 50~90 字：贴合当前世界观与场景的意外突发事件/剧情急转弯，克制白描，把锅甩给下家，禁网文套路）"'
      : '""'
  },
  "suggestEnding": "boolean（仅当回合数>=5且刚好到达自然收尾点时为 true，否则 false）",
  "endingReason": "string（suggestEnding 为 true 时写1句克制理由，否则空字符串）",
  "nextCard": {
    "type": "keyword",
    "prompt": "严格2-5字具体名词或短语（禁长句）",
    "hint": "10-20字简短提示",
    "matchTokens": ["1到2个2-4字匹配词"]
  }
}`;

    const parsed = await generateOpenAICompatJson<{
      cardIntegrated?: boolean;
      comment?: string;
      expansion?: string;
      twist?: string;
      cardFeedback?: string;
      gmContinuation?: string;
      criticalTwist?: string;
      suggestEnding?: boolean;
      endingReason?: string;
      nextCard?: unknown;
    }>({
      systemPrompt:
        '你是故事接龙结算引擎（@RuntimeEngine），严格按三个解耦字段输出：1. comment（<=15字，克制冷幽默，点评切入点或脑洞，禁感叹号和机械扣分话术）；2. expansion（30~80字，随输入长度精炼控制，自然有活人感的白描扩写，绝对忠实玩家原文，禁新增设定/物品/线索/台词、禁推动剧情、禁生硬生理/解剖词如指腹/虎口/指节/喉结/锁骨/瞳孔、禁重复凑数道具）；3. twist（仅大失败1~5点时输出50~90字贴合当前场景的合逻辑突发事件或急转弯把锅留给下家，6~20点必须为空字符串）。nextCard 固定输出 2~5 字 keyword 词卡。只输出合法 JSON，使用简体中文。',
      userPrompt,
    });

    const finalCardIntegrated = isEventCard
      ? cardMatched
      : cardMatched
      ? Boolean(parsed.cardIntegrated)
      : false;
    const rawNextCard = normalizeAiGeneratedCard(
      parsed.nextCard,
      `turn-${turnNumber + 1}`
    );
    const nextCard =
      rawNextCard && rawNextCard.type === 'keyword' ? rawNextCard : null;

    const fallbackComment = isEventCard
      ? cardMatched
        ? '接得稳，画面立住了。'
        : '光顾着交白卷了。'
      : finalCardIntegrated
      ? '切入点挺刁钻，稳当。'
      : '想法够野，漏了暗号。';

    const rawComment = parsed.comment || parsed.cardFeedback || '';
    const finalComment = sanitizeHostFeedback(rawComment, fallbackComment);

    const rawExpansion = (parsed.expansion || parsed.gmContinuation || '').trim();
    const finalExpansion =
      rawExpansion || '手上的动作收住，衣角晃了一下，声响落在原地。';

    const rawTwist = (parsed.twist || parsed.criticalTwist || '').trim();
    const finalTwist = isCritFail && rawTwist ? rawTwist : '';

    return {
      status: 200,
      body: {
        roll: safeRoll,
        tier,
        tierLabel,
        cardIntegrated: finalCardIntegrated,
        comment: finalComment,
        expansion: finalExpansion,
        twist: finalTwist,
        cardFeedback: finalComment,
        gmContinuation: finalExpansion,
        criticalTwist: finalTwist || undefined,
        suggestEnding: Boolean(parsed.suggestEnding) && turnNumber >= 5,
        endingReason: parsed.endingReason || '',
        ...(nextCard ? { nextCard } : {}),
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
    // Random between-turn W/EnvEvent is disabled; condition cards are strictly 2-5 char Assert keywords.
    const preferType = 'keyword';

    if (!prologue.trim()) {
      return {
        status: 400,
        body: { error: '缺少故事开头内容，无法生成动态词卡。' },
      };
    }

    const contextText = formatHistoryContext(title, prologue, recentTurns);

    const parsed = await generateOpenAICompatJson<Record<string, unknown>>({
      systemPrompt:
        '你是克制精准的中文故事词卡生成器。你完全贴合当前故事画风，生成 keyword 时必须只给 2~5 个字的具体名词、动作或短语（绝不写长句或修饰定语）。严格只输出合法 JSON 对象。',
      userPrompt: `${contextText}

---
${STYLE_ADAPTATION_RULE}
${
  excludePrompts.length > 0
    ? `【避免重复以下已用过的词卡】\n${excludePrompts.map((p) => `- ${p}`).join('\n')}`
    : ''
}

请为下一回合生成 1 张贴合当前画风的新关键词卡（Assert）。
严格输出合法 JSON 对象：
{
  "type": "${preferType}",
  "prompt": "严格2-5字的具体物件/动作/短语（如：外卖单、旧硬币、裂屏手机、说漏嘴，绝不写整句或带数量修饰语）",
  "hint": "10-20字简短提示",
  "matchTokens": ["1到2个2-4字匹配词"]
}`,
      temperature: 0.9,
      maxTokens: 350,
    });

    const card = normalizeAiGeneratedCard(parsed, `dyn-${Date.now()}`);
    if (!card || card.type !== 'keyword') {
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
      type?: string;
      label?: string;
      prompt?: string;
    };
    const isEventCard = conditionCard.type === 'event';

    const contextText = formatHistoryContext(title, prologue, recentTurns);

    const cardRule = isEventCard
      ? `【当前场景环境提示（仅作背景，严禁复读原文）】${conditionCard.prompt ?? ''}\n注意：这只是周围发生的事，绝对不要一字不差照抄或复读上面这句话！像正常人一样顺口接个反应或吐槽就行。`
      : `【本回合必含关键词】「${conditionCard.prompt ?? ''}」\n请在台词或动作里随口带出这个词，别显得刻意。`;

    const rolePrompt =
      mode === 'stand_in'
        ? `现在成员「${participant.name ?? '队友'}」暂时没空，请你替 TA 随手接一棒。写得像微信群或工位里正常真人在接龙：口语化、有包袱、简短自然，严格控制在 30~70 字以内。不要替系统写出最终成败。`
        : `现在轮到你作为「${participant.name ?? '队友'}${
            participant.personaTitle ? `（${participant.personaTitle}）` : ''
          }」接龙。
性格设定：${participant.personaPrompt || participant.personaTitle || '嘴快有梗的正常人类'}
写得像真人玩家在接龙：口语化、自然、带点人设特色或冷幽默包袱，严格控制在 30~70 字以内。只写角色随口说的话或做的动作，不要替系统写出最终结果。`;

    const parsed = await generateOpenAICompatJson<{ actionText?: string }>({
      systemPrompt:
        '你是和朋友一起摸鱼接龙的真实人类玩家，绝不是爱写小作文的 AI。你的文风口语、自然、简短（30~70字）、有生活感和冷幽默包袱。严禁油腻尬演和烂俗网文动作（绝对禁止“猛虎落地势”“一个滑铲”“嘴角勾起”“眼神骤然一冷”“深吸一口气”“空气瞬间凝固”），严禁照抄复读环境事件原文，也不强行拐进玄幻套路。严格只输出合法 JSON 对象。',
      userPrompt: `${contextText}

---
${STYLE_ADAPTATION_RULE}
${cardRule}
${rolePrompt}

严格输出 JSON：
{
  "actionText": "30-70字自然口语化的行动与台词"
}`,
      maxTokens: 260,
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

