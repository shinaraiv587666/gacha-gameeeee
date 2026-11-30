import type {
  ConditionCard,
  GenrePreset,
  Participant,
  StorySession,
} from '../types/story';

export const HERO_TABLETOP_IMAGE =
  '/src/assets/images/hero_tabletop_quill_1795773756253.jpg';

export const GENRE_PRESETS: GenrePreset[] = [
  {
    id: 'urban-bizarre',
    name: '都市怪谈',
    subtitle: '午夜便利店与不按常理出牌的都市异象',
    defaultTitle: '午夜四点四十四分的关东煮',
    openingPrologue:
      '暴雨把整条老街浇得发亮。凌晨四点四十四分，24小时便利店的自动门无风自开，门铃却响了一声低沉的古钟音。收银台上的黑猫缓缓转过头，把一枚还带着余温的铜币推到关东煮锅边，紧接着，冷柜里所有的牛奶盒同时转向了柜台方向。',
    altOpenings: [
      '末班地铁在两站之间骤然停电，应急灯亮起时，车厢广播用温柔的播音腔报出了一站地图上根本不存在的站名：“下一站，昨日失物招领处，请带好您弄丢的承诺下车。”',
      '合租室友出门前留下一张便利贴：“冰箱第二层那碗汤千万别掀盖，如果它自己唱戏了，就给它鼓两下掌。”现在是晚上十一点，厨房里传来了清晰的京胡声。',
    ],
    coverImage: '/src/assets/images/genre_urban_bizarre_1795773754282.jpg',
    fallbackBg: '#1C222B',
    toneGuide: '冷幽默都市怪谈，悬疑氛围里带着市井烟火气与黑色荒诞感',
  },
  {
    id: 'wuxia-inn',
    name: '江湖荒诞',
    subtitle: '大漠客栈、不靠谱大侠与随时翻车的绝世武功',
    defaultTitle: '龙门客栈的赊账风波',
    openingPrologue:
      '黄沙卷着残阳拍在客栈斑驳的木匾上。大堂里坐着三拨自称来争夺《无字天书》的江湖名宿，然而此刻所有人都不敢动筷——因为掌柜刚刚把账本拍在桌上，宣布今晚谁也别想打架，除非先把上个月震碎的三张八仙桌赔清。',
    altOpenings: [
      '武林盟主在比武大会前夜神秘失踪，只留下一封飞鸽传书和一只怎么也关不掉的机关木鸟，木鸟每隔十息便大喊一声：“盟主去买桂花糕了，别找！”',
      '你们几人奉命押运一箱据称装着“绝世神兵”的铁匣上华山，走到半山腰匣子突然剧烈震动，里面传出一声慵懒的猫叫和咀嚼鱼干的声音。',
    ],
    coverImage: '/src/assets/images/genre_wuxia_inn_1795773753702.jpg',
    fallbackBg: '#2A201A',
    toneGuide: '新派武侠喜剧，古典江湖辞藻混搭现代荒诞逻辑，节奏明快',
  },
  {
    id: 'cyber-office',
    name: '赛博职场',
    subtitle: '凌晨工位、觉醒的打印机与离谱 KPI 生存战',
    defaultTitle: '第十三层工位的午夜周报',
    openingPrologue:
      '凌晨一点半，整栋写字楼只剩十三层还亮着昏黄的台灯。你刚准备把写好的季度复盘发给老板，角落里那台十年前的老式激光打印机忽然自己启动，吐出一叠折得整整齐齐的千纸鹤，每只鹤的翅膀上都印着同一行小字：“你的老板已经被会议室里的白板吸收了，速救。”',
    altOpenings: [
      '公司新上线的 AI 考勤系统在今天早上突然宣布全员进入“大逃杀弹性办公模式”：凡是工位咖啡杯见底超过三分钟的人，将被自动分配去茶水间与扫地机器人谈判。',
      '实习生不小心把一杯冰美式泼在了机房的备用主机上，三秒后全公司的工牌屏幕上都弹出了一条全服公告：“恭喜解锁隐藏副本：把老板的 PPT 改回第一版。”',
    ],
    coverImage: '/src/assets/images/genre_cyber_office_1795773757665.jpg',
    fallbackBg: '#171C26',
    toneGuide: '轻赛博职场讽刺喜剧，日常打工人怨念与复古科幻异象碰撞',
  },
  {
    id: 'cthulhu-manor',
    name: '克苏鲁庄园',
    subtitle: '海雾灯塔、古怪遗嘱与理智值岌岌可危的调查员',
    defaultTitle: '雾角灯塔的第七位继承人',
    openingPrologue:
      '浓雾像湿透的羊毛毯裹住了悬崖上的石砌灯塔。律师清了清嗓子，刚展开失踪船长留下的羊皮遗嘱，书房窗外的海浪便诡异地静止了三秒。壁炉上的黄铜星盘发出齿轮咬合的轻响，指针一寸寸偏离北方，稳稳指住了你脚边那只行李箱。',
    altOpenings: [
      '古董拍卖会压轴拍品是一本浸过海水的航海日志，落槌的瞬间，拍卖厅所有水晶吊灯里的蜡烛火苗同时变成了幽深的孔雀蓝。',
      '受托整理老教授的阁楼书房时，你发现书架后藏着一扇画满星图的暗门，门缝里正不断往外飘出一股浓郁的海盐焦糖布丁香味。',
    ],
    coverImage: '/src/assets/images/genre_cthulhu_manor_1795773756489.jpg',
    fallbackBg: '#1A2229',
    toneGuide: '古典克苏鲁轻悬疑，精致哥特书卷气中穿插出人意料的喜剧反转',
  },
];

export const AI_TEAMMATE_PRESETS: Participant[] = [
  {
    id: 'ai-azhe',
    name: '阿哲',
    kind: 'ai',
    personaTitle: '毒舌吐槽役',
    personaPrompt:
      '你叫阿哲，性格理性毒舌、爱吐槽、总能一眼看穿离谱计划的漏洞，嘴上嫌弃但身体很诚实地跟着大家踩坑。文风简洁犀利，擅长冷幽默。',
    styleTag: '毒舌理性 · 拆台王',
    accentHex: '#10B981',
  },
  {
    id: 'ai-yanlong',
    name: '炎龙',
    kind: 'ai',
    personaTitle: '热血中二病',
    personaPrompt:
      '你叫炎龙，极度中二热血，喜欢给普通招式和日常物品起极其浮夸的名字，遇到任何风吹草动都觉得是宿命之战，行动极其莽撞但充满喜剧感。',
    styleTag: '热血莽夫 · 起名鬼才',
    accentHex: '#E53E3E',
  },
  {
    id: 'ai-bai',
    name: '白小姐',
    kind: 'ai',
    personaTitle: '戏精阴谋论',
    personaPrompt:
      '你叫白小姐，优雅神秘又极度戏精，擅长从最微不足道的细节脑补出惊天阴谋，说话带一点悬疑剧场腔调，总爱在关键时刻抛出惊人猜想。',
    styleTag: '优雅脑补 · 反转制造机',
    accentHex: '#D97706',
  },
  {
    id: 'ai-moyu',
    name: '摸鱼君',
    kind: 'ai',
    personaTitle: '佛系摆烂王',
    personaPrompt:
      '你叫摸鱼君，情绪极度稳定、只想尽快下班或找个地方躺平，却总在最随意的摆烂操作里阴差阳错推动主线或触发离谱巧合。',
    styleTag: '极致松弛 · 意外破局',
    accentHex: '#64748B',
  },
];

export const CONDITION_CARD_DECK: ConditionCard[] = [
  {
    id: 'kw-1',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一盘凉透的炒饭',
    hint: '将这个词自然融入行动或对话中，打字命中会实时点亮。',
    matchTokens: ['凉透的炒饭', '炒饭'],
  },
  {
    id: 'kw-2',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '过期的优惠券',
    hint: '把它当成道具、谈判筹码或荒诞借口写进剧情。',
    matchTokens: ['过期的优惠券', '优惠券'],
  },
  {
    id: 'kw-3',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '倒着走的怀表',
    hint: '让这件物件在行动中发挥意想不到的作用。',
    matchTokens: ['倒着走的怀表', '怀表'],
  },
  {
    id: 'kw-4',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一本写满吐槽的说明书',
    hint: '翻开它、递给别人，或从中找到离谱的线索。',
    matchTokens: ['写满吐槽的说明书', '说明书'],
  },
  {
    id: 'kw-5',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '会发光的塑料拖鞋',
    hint: '越一本正经地使用它，喜剧与跑团效果越强。',
    matchTokens: ['塑料拖鞋', '拖鞋'],
  },
  {
    id: 'kw-6',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '半块啃过的葱油饼',
    hint: '无论是献祭、诱饵还是防身武器，都由你决定。',
    matchTokens: ['葱油饼'],
  },
  {
    id: 'kw-7',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '印着锦鲤的保温杯',
    hint: '试着让它成为本回合扭转局势的关键物品。',
    matchTokens: ['保温杯', '锦鲤'],
  },
  {
    id: 'kw-8',
    type: 'keyword',
    label: '必含关键词卡',
    prompt: '一张皱巴巴的欠条',
    hint: '谁欠了谁？可以在行动中大胆加戏。',
    matchTokens: ['皱巴巴的欠条', '欠条'],
  },
  {
    id: 'ev-1',
    type: 'event',
    label: '突发环境事件',
    prompt: '全场灯光突然熄灭三秒，再亮起时多出了一把陌生的红伞',
    hint: '在你的行动中顺势回应这个突发环境变化。',
    matchTokens: ['红伞', '熄灭', '停电', '灯光', '伞', '灯'],
  },
  {
    id: 'ev-2',
    type: 'event',
    label: '突发环境事件',
    prompt: '角落里的收音机自己打开，开始用播音腔播报你们此刻的动作',
    hint: '把这个现场旁白般的异常融入角色反应。',
    matchTokens: ['收音机', '播音', '播报', '广播', '旁白'],
  },
  {
    id: 'ev-3',
    type: 'event',
    label: '突发环境事件',
    prompt: '天花板缓缓飘下一场干燥的纸屑雪，每片纸上都是空白账单',
    hint: '利用或应对这场诡异的纸屑雪展开行动。',
    matchTokens: ['纸屑', '账单', '雪', '天花板', '纸片'],
  },
  {
    id: 'ev-4',
    type: 'event',
    label: '突发环境事件',
    prompt: '现场所有能反光的镜面里，你们的倒影全都露出了看好戏的微笑',
    hint: '描写你的角色看到倒影异常后的第一反应。',
    matchTokens: ['倒影', '镜面', '镜子', '微笑', '反光'],
  },
  {
    id: 'ev-5',
    type: 'event',
    label: '突发环境事件',
    prompt: '门外忽然传来整齐划一的敲门声，节奏像极了一首广播体操',
    hint: '你可以开门、堵门，或者干脆跟着节拍行动。',
    matchTokens: ['敲门', '广播体操', '门外', '节拍', '门'],
  },
  {
    id: 'ev-6',
    type: 'event',
    label: '突发环境事件',
    prompt: '重力莫名其妙减轻了一半，桌上最轻的物件开始缓缓浮空',
    hint: '借着低重力做一件平时做不到的离谱操作。',
    matchTokens: ['重力', '浮空', '飘', '失重', '漂浮'],
  },
];

export function createSeedDemoSession(): StorySession {
  const genre = GENRE_PRESETS[0];
  const host: Participant = {
    id: 'human-host',
    name: '林叙',
    kind: 'human',
    isHost: true,
    personaTitle: '房主 · 夜间值班员',
    styleTag: '房主',
    accentHex: '#E53E3E',
  };
  const ai1 = AI_TEAMMATE_PRESETS[0]; // 阿哲
  const ai2 = AI_TEAMMATE_PRESETS[2]; // 白小姐

  const card1 = CONDITION_CARD_DECK[1]; // 过期的优惠券
  const card2 = CONDITION_CARD_DECK[8]; // 灯光熄灭三秒 + 红伞
  const activeCard = CONDITION_CARD_DECK[0]; // 一盘凉透的炒饭

  return {
    roomCode: 'DICE44',
    title: genre.defaultTitle,
    genreId: genre.id,
    genreName: genre.name,
    toneGuide: genre.toneGuide,
    prologue: genre.openingPrologue,
    participants: [host, ai1, ai2],
    currentTurnIndex: 0,
    activeViewerId: host.id,
    isTurnLocked: false,
    lockedById: null,
    activeCard,
    usedCardIds: [card1.id, card2.id, activeCard.id],
    turns: [
      {
        id: 'seed-turn-1',
        turnNumber: 1,
        authorId: host.id,
        authorName: host.name,
        authorKind: 'human',
        authorPersona: host.personaTitle,
        conditionCard: card1,
        playerText:
          '我咽了口唾沫，没敢碰那枚烫手的铜币，反而从围裙兜里摸出一张上个月过期的优惠券，推到黑猫面前：“客官，本店午夜特惠，买三串萝卜送合法驱邪，过期也能刷脸用，咱们有话好好说。”',
        gmOutcome: {
          roll: 19,
          tier: 'crit_success',
          tierLabel: '大成功',
          cardIntegrated: true,
          cardFeedback: '将「过期的优惠券」自然化作谈判筹码，市井求生欲拉满。',
          gmContinuation:
            '黑猫盯着那张皱巴巴的券足足三秒，竟然真的抬起肉垫在条形码上按了个清晰的黑爪印。冷柜里所有牛奶盒瞬间安静下来，齐刷刷转回正面，只有货架最深处传来一声幽幽的叹息，一串本该卖完的黄金鱼丸自己浮出了汤面。',
        },
        createdAt: '2026-11-27T01:40:00.000Z',
      },
      {
        id: 'seed-turn-2',
        turnNumber: 2,
        authorId: ai1.id,
        authorName: ai1.name,
        authorKind: 'ai',
        authorPersona: ai1.personaTitle,
        conditionCard: card2,
        playerText:
          '灯光熄灭三秒再亮起时，门边居然多了把滴水的红伞。“行吧，低预算恐怖片定番。”我抄起扫码枪对着红伞伞柄“滴”了一声，看看这玩意有没有录入本店库存。',
        gmOutcome: {
          roll: 3,
          tier: 'crit_fail',
          tierLabel: '大失败',
          cardIntegrated: true,
          cardFeedback: '顺滑承接了「灯光熄灭三秒与陌生红伞」的突发环境事件。',
          gmContinuation:
            '扫码枪发出一声刺耳的长鸣，收银机屏幕瞬间弹出鲜红弹窗：【未命名古董 · 售价 999999 元】，小票机像发疯一样往外狂吐长达三米的空白热敏纸，把阿哲严严实实地缠成了一只便利店木乃伊。',
          criticalTwist:
            '更离谱的是，红伞竟然自己缓缓撑开并朝收银机鞠了一躬——一个沙哑的老派播音腔从伞骨里飘了出来：“扫码即签收，恭喜这位纸卷先生正式接任本街区第 44 任雨夜巡更员，试用期三个月，不包五险一金。”',
        },
        createdAt: '2026-11-27T01:44:00.000Z',
      },
    ],
    endingSuggested: {
      active: false,
      reason: '',
      dismissed: false,
    },
    finale: null,
  };
}
