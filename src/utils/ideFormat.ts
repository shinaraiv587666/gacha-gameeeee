import type { DiceRollOutcome, Participant } from '../types/story.ts';

export interface RandomTeammateProfile {
  name: string;
  personality: string;
}

export interface LogcatRollFormat {
  level: 'I' | 'W' | 'E';
  tag: string;
  status: string;
  line: string;
}

const LOCAL_RANDOM_TEAMMATES: RandomTeammateProfile[] = [
  {
    name: '老陈',
    personality: '嘴硬心软的熬夜架构师，遇事总先怀疑是缓存没清，关键时刻却最靠谱。',
  },
  {
    name: '王大爷',
    personality: '满脑子阴谋论的物业保安大爷，手里永远拎着保温杯和一串神秘钥匙。',
  },
  {
    name: '林小满',
    personality: '把一切危机都当成打卡素材的乐观探店博主，说话自带弹幕感。',
  },
  {
    name: '周半仙',
    personality: '一边翻旧黄历一边讲量子力学的江湖神棍，极其擅长一本正经地胡说八道。',
  },
  {
    name: '阿橘',
    personality: '懒洋洋但毒舌的茶馆掌柜，嘴上说着别惹麻烦，手里已经抄起了算盘。',
  },
  {
    name: '沈知微',
    personality: '强迫症晚期的冷面记录员，哪怕天塌下来也要先把时间地点对齐格式。',
  },
  {
    name: '陆三斤',
    personality: '热心肠却总帮倒忙的夜市炒饭师傅，坚信没有什么僵局是一勺猛火颠勺解决不了的。',
  },
  {
    name: '苏明镜',
    personality: '表面温和礼貌、实则看热闹不嫌事大的古董店老板，最爱顺水推舟拱火。',
  },
  {
    name: '江不语',
    personality: '平时惜字如金的高冷独行侠，一开口就是让全场瞬间冷场的神级吐槽。',
  },
  {
    name: '许念安',
    personality: '随身带满零食和应急工具包的社恐发明家，紧张时语速快得像念咒语。',
  },
  {
    name: '秦老板',
    personality: '精打细算到每一毛钱的抠门富商，谈生死大事也要先算算投入产出比。',
  },
  {
    name: '叶青岚',
    personality: '行动力爆表的热血路痴，每次都自信带路结果把全队领进更离谱的支线。',
  },
];

const DEFECT_TAG_PREFIXES = ['P0', 'WontFix', 'P1', 'Hotfix', 'CantRepro', 'P2'];

/**
 * Formats a participant into an Android Studio Project tree Kotlin filename,
 * e.g. qa_陈墨.kt, bot_王大爷.kt, dev_周明.kt.
 */
export function formatParticipantFilename(
  participant: Pick<Participant, 'name' | 'kind' | 'isHost'>,
  index: number
): string {
  const prefix =
    participant.kind === 'ai'
      ? 'bot'
      : participant.isHost
      ? 'qa'
      : 'dev';
  const cleaned = participant.name
    .trim()
    .replace(/[\s/\\:*?"<>|]+/g, '_')
    .slice(0, 14);
  const safeBase = cleaned || `member_${index + 1}`;
  return `${prefix}_${safeBase}.kt`;
}

/**
 * Formats a D20 outcome into an authentic compact Android Logcat verdict line.
 */
export function formatLogcatRollBadge(
  roll: number,
  tier: DiceRollOutcome['tier']
): LogcatRollFormat {
  if (tier === 'crit_success') {
    return {
      level: 'I',
      tag: 'DiceEngine',
      status: 'PASS - CRITICAL',
      line: `I/DiceEngine [${roll}/20 PASS - CRITICAL]`,
    };
  }
  if (tier === 'success') {
    return {
      level: 'I',
      tag: 'DiceEngine',
      status: 'OK',
      line: `I/DiceEngine [${roll}/20 OK]`,
    };
  }
  if (tier === 'partial') {
    return {
      level: 'W',
      tag: 'DiceEngine',
      status: 'WARN',
      line: `W/DiceEngine [${roll}/20 WARN]`,
    };
  }
  return {
    level: 'E',
    tag: 'FATAL EXCEPTION',
    status: 'CRASH',
    line: `E/FATAL EXCEPTION [${roll}/20 CRASH]`,
  };
}

/**
 * Wraps an AI award title into a QA defect-style tag like [P0-甩锅大师] or [WontFix-强行圆场].
 */
export function formatDefectAwardTag(awardTitle: string, index: number): string {
  const clean = awardTitle.trim().replace(/^[\[【「]+|[\]】」]+$/g, '');
  if (!clean) {
    return `[${DEFECT_TAG_PREFIXES[index % DEFECT_TAG_PREFIXES.length]}-神秘吃瓜员]`;
  }
  if (/^(P[0-3]|WontFix|Hotfix|CantRepro|ByDesign)-/i.test(clean)) {
    return `[${clean}]`;
  }
  const prefix = DEFECT_TAG_PREFIXES[index % DEFECT_TAG_PREFIXES.length];
  return `[${prefix}-${clean}]`;
}

/**
 * Strips optional disguised Git branch prefixes (e.g. room/ABC123 or #ISSUE-ABC123)
 * so users can paste copied branch names straight into the join box.
 */
export function normalizeRoomCodeInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^(ROOM\/|BRANCH\/|FEAT\/|#?ISSUE-)/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

/**
 * Local zero-latency fallback pool for random AI teammates if the LLM endpoint
 * is transiently unavailable.
 */
export function pickLocalRandomTeammate(
  existingNames: string[] = [],
  lastGeneratedName?: string
): RandomTeammateProfile {
  const blocked = new Set(
    [...existingNames, lastGeneratedName ?? '']
      .map((n) => n.trim())
      .filter(Boolean)
  );
  const candidates = LOCAL_RANDOM_TEAMMATES.filter((c) => !blocked.has(c.name));
  const pool = candidates.length > 0 ? candidates : LOCAL_RANDOM_TEAMMATES;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Formats a token count concisely (e.g. 840 -> "840", 1420 -> "1.4k", 12840 -> "12.8k").
 */
export function formatTokenCountShort(count: number): string {
  const safe = Math.max(0, Math.round(count));
  if (safe < 1000) return String(safe);
  return `${(safe / 1000).toFixed(1)}k`;
}

/**
 * Formats current-turn and session-total LLM token usage to look like
 * Android Studio's bottom-right heap memory indicator (e.g. "Heap: 1.4k / 12.8k tok").
 */
export function formatTokenHeapLabel(
  lastTotal: number,
  sessionTotal: number
): string {
  return `Heap: ${formatTokenCountShort(lastTotal)} / ${formatTokenCountShort(sessionTotal)} tok`;
}
