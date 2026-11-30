import type { ConditionCard } from '../types/story';

export const DEFAULT_FREEFORM_GENRE_ID = 'freeform';
export const DEFAULT_FREEFORM_GENRE_NAME = '自由创作';
export const DEFAULT_UNTITLED_STORY = '未命名故事';

/**
 * 完全通用、不挑时代与题材的兜底脑洞词卡与突发事件池。
 * 无论是古代仙侠、星际科幻、校园日常、悬疑推理还是荒诞喜剧，都能自然融入。
 * 正常对局中会优先由 AI 结合当前剧情动态生成贴合画风的词卡，此卡池仅作为首屏秒开与离线兜底。
 */
export const UNIVERSAL_CONDITION_CARD_DECK: ConditionCard[] = [
  {
    id: 'uni-kw-1',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一枚来历不明的旧硬币',
    hint: '将这个意象自然融入行动或对话中，打字命中会实时点亮。',
    matchTokens: ['旧硬币', '硬币', '钱币'],
  },
  {
    id: 'uni-kw-2',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '半张被撕掉的纸条',
    hint: '把它当成线索、借口或意料之外的道具写进剧情。',
    matchTokens: ['撕掉的纸条', '纸条', '纸片'],
  },
  {
    id: 'uni-kw-3',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一句不小心说漏嘴的秘密',
    hint: '借角色的台词或动作，引出一个令人在意的秘密。',
    matchTokens: ['说漏嘴', '秘密', '漏嘴'],
  },
  {
    id: 'uni-kw-4',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一把没有钥匙孔的锁',
    hint: '让这个古怪物件成为推动剧情或制造笑点的契机。',
    matchTokens: ['钥匙孔', '没有钥匙', '锁'],
  },
  {
    id: 'uni-kw-5',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一份不合时宜的礼物',
    hint: '越是在紧要关头出现，戏剧反差感越强。',
    matchTokens: ['不合时宜的礼物', '礼物'],
  },
  {
    id: 'uni-kw-6',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一只死死盯着人的小动物',
    hint: '猫、鸟、壁虎或任何符合当前世界观的生灵都可以。',
    matchTokens: ['小动物', '盯着', '动物'],
  },
  {
    id: 'uni-kw-7',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一阵莫名其妙的香味',
    hint: '用气味触发角色的直觉、回忆或离谱联想。',
    matchTokens: ['香味', '香气'],
  },
  {
    id: 'uni-kw-8',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一个自称认识你的陌生人',
    hint: 'TA 到底是谁？大胆在行动中接下这出戏。',
    matchTokens: ['陌生人', '认识你'],
  },
  {
    id: 'uni-kw-9',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一张写错名字的欠条',
    hint: '谁欠了谁的人情或账目，可以自由发挥。',
    matchTokens: ['欠条', '写错名字'],
  },
  {
    id: 'uni-kw-10',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一件明显不属于这里的物件',
    hint: '由你来决定这件格格不入的东西到底是什么。',
    matchTokens: ['不属于这里', '物件', '东西'],
  },
  {
    id: 'uni-ev-1',
    type: 'event',
    label: '突发环境事件',
    prompt: '周围突然陷入绝对安静，紧接着远处传来一声清脆的碎裂声',
    hint: '在你的行动中顺势回应这个突发声响与气氛骤变。',
    matchTokens: ['安静', '碎裂', '声音', '声响', '碎'],
  },
  {
    id: 'uni-ev-2',
    type: 'event',
    label: '突发环境事件',
    prompt: '光线骤然暗了一瞬，再恢复时现场有一样东西挪动了位置',
    hint: '描写你的角色察觉异常后的第一反应。',
    matchTokens: ['光线', '变暗', '暗了', '挪动', '位置', '移动'],
  },
  {
    id: 'uni-ev-3',
    type: 'event',
    label: '突发环境事件',
    prompt: '一阵突如其来的怪风卷过，把在场最轻的一件东西吹向了角落',
    hint: '追上去、借风势行动，或干脆借题发挥。',
    matchTokens: ['怪风', '风', '吹', '角落'],
  },
  {
    id: 'uni-ev-4',
    type: 'event',
    label: '突发环境事件',
    prompt: '脚下传来轻微的震动，仿佛有什么庞然大物正从附近经过',
    hint: '结合当前世界观应对这场突如其来的震动。',
    matchTokens: ['震动', '脚下', '摇晃', '晃动', '抖'],
  },
  {
    id: 'uni-ev-5',
    type: 'event',
    label: '突发环境事件',
    prompt: '一个谁都没注意到的旁观者突然轻轻鼓了三下掌',
    hint: '面对这个突兀的掌声，你的角色会怎么做？',
    matchTokens: ['鼓掌', '掌声', '旁观者', '拍手'],
  },
  {
    id: 'uni-ev-6',
    type: 'event',
    label: '突发环境事件',
    prompt: '时间感仿佛卡顿了半拍，刚才说过的一句话在空气里重复回响',
    hint: '顺着这股诡异或荒诞的回响展开下一步行动。',
    matchTokens: ['回响', '卡顿', '重复', '时间', '回音'],
  },
];

// Exported alias for backward compatibility
export const CONDITION_CARD_DECK = UNIVERSAL_CONDITION_CARD_DECK;
