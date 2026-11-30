import type { ConditionCard } from '../types/story';

export const DEFAULT_FREEFORM_GENRE_ID = 'freeform';
export const DEFAULT_FREEFORM_GENRE_NAME = '自由创作';
export const DEFAULT_UNTITLED_STORY = '未命名故事';

/**
 * 完全通用、不挑时代与题材的兜底可选灵感词池。
 * - 严格限制为 2~5 字具体词或短语，仅供灵感参考，无任何校验或惩罚。
 */
export const UNIVERSAL_CONDITION_CARD_DECK: ConditionCard[] = [
  {
    id: 'uni-kw-1',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '旧硬币',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['旧硬币', '硬币'],
  },
  {
    id: 'uni-kw-2',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '半张纸条',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['半张纸条', '纸条'],
  },
  {
    id: 'uni-kw-3',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '说漏嘴',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['说漏嘴', '漏嘴'],
  },
  {
    id: 'uni-kw-4',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '生锈铁锁',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['生锈铁锁', '铁锁'],
  },
  {
    id: 'uni-kw-5',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '错送外卖',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['错送外卖', '外卖'],
  },
  {
    id: 'uni-kw-6',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '流浪猫',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['流浪猫', '野猫'],
  },
  {
    id: 'uni-kw-7',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '糊味',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['糊味', '焦味'],
  },
  {
    id: 'uni-kw-8',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '假欠条',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['假欠条', '欠条'],
  },
  {
    id: 'uni-kw-9',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '备用钥匙',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['备用钥匙', '钥匙'],
  },
  {
    id: 'uni-kw-10',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '裂屏手机',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['裂屏手机', '手机'],
  },
  {
    id: 'uni-kw-11',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '门卡',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['门卡', '工卡'],
  },
  {
    id: 'uni-kw-12',
    type: 'keyword',
    label: '可选灵感词',
    prompt: '手写收据',
    hint: '可选灵感提示，想用就用。',
    matchTokens: ['手写收据', '收据'],
  },
];

// Exported alias for backward compatibility
export const CONDITION_CARD_DECK = UNIVERSAL_CONDITION_CARD_DECK;
