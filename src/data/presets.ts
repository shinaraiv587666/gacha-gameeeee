import type { ConditionCard } from '../types/story';

export const DEFAULT_FREEFORM_GENRE_ID = 'freeform';
export const DEFAULT_FREEFORM_GENRE_NAME = '自由创作';
export const DEFAULT_UNTITLED_STORY = '未命名故事';

/**
 * 完全通用、不挑时代与题材的兜底词卡与突发事件池。
 * - keyword (Assert): 严格限制为 2~5 字的具体词或短语，方便自然融入且精准校验。
 * - event (W/EnvEvent): 仅作剧情背景提示，不走整句精确匹配扣分。
 */
export const UNIVERSAL_CONDITION_CARD_DECK: ConditionCard[] = [
  {
    id: 'uni-kw-1',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '旧硬币',
    hint: '把这枚物件自然带进动作或台词即可。',
    matchTokens: ['旧硬币', '硬币'],
  },
  {
    id: 'uni-kw-2',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '半张纸条',
    hint: '当成线索、借口或随手道具写进去。',
    matchTokens: ['半张纸条', '纸条'],
  },
  {
    id: 'uni-kw-3',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '说漏嘴',
    hint: '借一句口误带出意外信息。',
    matchTokens: ['说漏嘴', '漏嘴'],
  },
  {
    id: 'uni-kw-4',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '生锈铁锁',
    hint: '当作障碍或趁手物件都行。',
    matchTokens: ['生锈铁锁', '铁锁'],
  },
  {
    id: 'uni-kw-5',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '错送外卖',
    hint: '越不合时宜越有戏。',
    matchTokens: ['错送外卖', '外卖'],
  },
  {
    id: 'uni-kw-6',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '流浪猫',
    hint: '让它路过、捣乱或围观都可以。',
    matchTokens: ['流浪猫', '野猫'],
  },
  {
    id: 'uni-kw-7',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '糊味',
    hint: '用气味引出新的怀疑或乌龙。',
    matchTokens: ['糊味', '焦味'],
  },
  {
    id: 'uni-kw-8',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '假欠条',
    hint: '顺手拿它当借口或翻旧账。',
    matchTokens: ['假欠条', '欠条'],
  },
  {
    id: 'uni-kw-9',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '备用钥匙',
    hint: '掏出来、藏起来或认错门都可以。',
    matchTokens: ['备用钥匙', '钥匙'],
  },
  {
    id: 'uni-kw-10',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '裂屏手机',
    hint: '用来照明、查记录或当借口都行。',
    matchTokens: ['裂屏手机', '手机'],
  },
  {
    id: 'uni-ev-1',
    type: 'event',
    label: '突发环境事件',
    prompt: '头顶的灯突然闪了两下，隔壁传出一声闷响',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['闷响'],
  },
  {
    id: 'uni-ev-2',
    type: 'event',
    label: '突发环境事件',
    prompt: '门缝底下忽然塞进来一张折成方块的便签',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['便签'],
  },
  {
    id: 'uni-ev-3',
    type: 'event',
    label: '突发环境事件',
    prompt: '窗外一阵穿堂风刮过，把桌上的几页纸吹散一地',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['穿堂风'],
  },
  {
    id: 'uni-ev-4',
    type: 'event',
    label: '突发环境事件',
    prompt: '角落里不知谁的闹钟突然响起，还是老式广播体操旋律',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['闹钟'],
  },
  {
    id: 'uni-ev-5',
    type: 'event',
    label: '突发环境事件',
    prompt: '门外有人轻轻敲了三下，隔着门喊错了一个名字',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['敲门'],
  },
  {
    id: 'uni-ev-6',
    type: 'event',
    label: '突发环境事件',
    prompt: '天花板忽然掉下来一小块墙皮，正好落在两人中间',
    hint: '场景背景提示，顺势接戏即可，无需照抄原文。',
    matchTokens: ['墙皮'],
  },
];

// Exported alias for backward compatibility
export const CONDITION_CARD_DECK = UNIVERSAL_CONDITION_CARD_DECK;
