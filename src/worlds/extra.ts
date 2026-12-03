import type { WorldDef } from '../core/types';
import { initialStats } from '../core/state';

// 三个轻量级原创世界：共用通用机制，属性较为简单。

export const crownWorld: WorldDef = {
  id: 'crown',
  title: '灰烬王冠 · 王位继承',
  emoji: '👑',
  cover: ['#7f1d1d', '#4c1d95'],
  blurb: '老王驾崩，王冠蒙尘。作为不被看好的第三顺位继承人，在权臣与兄长之间夺回属于你的王座。',
  description:
    '维瑟兰王国的老王在冬夜里猝然离世，没有留下遗诏。长兄手握北境军团，次姊掌控着王都的金库与商会，' +
    '而你——最年幼的继承人——只有一座边陲城堡和一位忠心的老骑士。议会将在九十天后推举新王。' +
    '结盟、联姻、征税、练兵，或是求助于森林深处古老的灰烬教团。每回合度过十天。',
  tags: ['奇幻', '策略'],
  stats: [
    { key: '威望', display: 'bar', initial: 25, min: 0, max: 100 },
    { key: '金库', display: 'money', initial: 300, unit: '金' },
    { key: '军力', display: 'bar', initial: 20, min: 0, max: 100 },
    { key: '民心', display: 'bar', initial: 45, min: 0, max: 100 },
    { key: '秘术', display: 'bar', initial: 5, min: 0, max: 100 },
  ],
  setup: [{ key: 'name', label: '你的名字', type: 'text', placeholder: '例如：艾瑟·维恩' }],
  playCount: 58300,
  rating: 4.5,
  turnUnit: '十天',
  systemPrompt: (setup) => `【世界】《灰烬王冠》：原创低魔奇幻的王位继承故事。维瑟兰王国的老王驾崩，无遗诏，议会将在九十天后推举新王。
【玩家身份】${setup.name || '第三顺位继承人'}，最年幼、最不被看好的王位继承人，据有边陲的霜栎堡。
【主要人物】长兄罗德里克（北境军团统帅，勇猛而多疑）；次姊伊莎琳（掌管金库与商会，精于算计）；老骑士戈文（玩家的监护人，忠诚）；宰相莫尔坎（老谋深算，立场不明）；灰烬教团的盲眼女祭司苏薇。
【玩法】每回合约十天。属性：威望/军力/民心/秘术(0-100)，金库(金币)。日期格式如 "灰烬历312年 第3旬"。玩家可以外交、征税、练兵、刺探、求助秘术等。九旬之后议会推举新王，依据各项属性与盟友决定结局。
【语气】厚重的史诗感，宫廷权谋，战斗与阴谋只做克制描写。`,
  init: (setup) => {
    const name = (setup.name || '').trim() || '艾瑟·维恩';
    return {
      setup: { ...setup, name },
      state: {
        stats: initialStats(crownWorld.stats),
        relationships: { 戈文: { value: 70, note: '老骑士 · 监护人' }, 罗德里克: { value: -20, note: '长兄' }, 伊莎琳: { value: -5, note: '次姊' }, 莫尔坎: { value: 0, note: '宰相' } },
        date: '灰烬历312年 第1旬',
        flags: { 姓名: name, 领地: '霜栎堡' },
      },
      opening: {
        narrative:
          `丧钟在王都响了整整一夜。消息传到霜栎堡时，壁炉里的火已经快熄了：老王驾崩，没有遗诏。\n\n` +
          `你——${name}——是他最小的孩子，也是三位继承人里最不被看好的一个。长兄罗德里克的北境军团已经拔营南下；次姊伊莎琳一夜之间封存了王都金库。议会宣布：九十天后，在灰烬圣殿推举新王。\n\n` +
          `老骑士戈文把一柄蒙尘的旧剑放在你面前的桌上。窗外，雪落在城垛上，没有一点声音。`,
        dialogue: [{ speaker: '戈文', text: '殿下，我们只有三百枚金币、两百名守军和九十天时间。但王冠从来不只属于拳头最硬的人。' }],
        choices: ['写信给边境领主们寻求结盟', '整顿霜栎堡的守军', '秘密前往王都拜访宰相莫尔坎', '去森林里寻找灰烬教团'],
      },
    };
  },
};

export const echoWorld: WorldDef = {
  id: 'echo',
  title: '深空回声 · 废弃空间站',
  emoji: '🛰️',
  cover: ['#0c4a6e', '#312e81'],
  blurb: '你从休眠舱醒来，空间站「远岸七号」一片死寂。氧气在减少，而广播里有人在重复你的名字。',
  description:
    '木星轨道上的科研空间站「远岸七号」在十四个月前失去了联系。你是搜救船上唯一还醒着的工程师。' +
    '舱门之后，是断电的走廊、被匆忙丢下的个人物品，以及一段不断循环的求救广播——那声音听起来像你自己。' +
    '每回合约一小时：搜索舱段、修复系统、拼凑线索，在氧气耗尽之前查明真相。',
  tags: ['科幻', '悬疑'],
  stats: [
    { key: '氧气', display: 'bar', initial: 85, min: 0, max: 100 },
    { key: '体力', display: 'bar', initial: 80, min: 0, max: 100 },
    { key: '理智', display: 'bar', initial: 75, min: 0, max: 100 },
    { key: '电力', display: 'bar', initial: 30, min: 0, max: 100 },
    { key: '线索', display: 'number', initial: 0, min: 0, max: 99, unit: '条' },
  ],
  setup: [{ key: 'name', label: '你的名字', type: 'text', placeholder: '例如：岑野' }],
  playCount: 66100,
  rating: 4.7,
  turnUnit: '一小时',
  systemPrompt: (setup) => `【世界】《深空回声》：原创的硬科幻悬疑。木星轨道的科研空间站「远岸七号」十四个月前失联，玩家随搜救船抵达。
【玩家身份】${setup.name || '搜救工程师'}，搜救船「信天翁号」的工程师，目前唯一清醒的船员。
【要素】空间站 AI「灯塔」（记忆残缺，语气礼貌而古怪）；循环广播里疑似玩家本人的声音；失踪的十二名站员留下的日志；主反应堆、温室舱、观测穹顶、医疗舱、数据核心等舱段。真相由你逐步设计并保持前后一致。
【玩法】每回合约一小时。属性：氧气/体力/理智/电力(0-100)，线索(条)。日期格式如 "任务第1天 03时"。氧气或理智归零则 gameOver。集齐足够线索后揭示真相并给出结局。
【语气】冷峻、克制的悬疑氛围；心理惊悚为主，不描写血腥细节。`,
  init: (setup) => {
    const name = (setup.name || '').trim() || '岑野';
    return {
      setup: { ...setup, name },
      state: {
        stats: initialStats(echoWorld.stats),
        relationships: { 灯塔: { value: 0, note: '空间站 AI' } },
        date: '任务第1天 01时',
        flags: { 姓名: name, 多功能扳手: true },
      },
      opening: {
        narrative:
          `休眠舱的盖子嘶地弹开，冷雾散去。搜救船「信天翁号」已经自动完成了对接——舷窗外，木星的条纹像一只巨大的眼睛，「远岸七号」空间站沉默地悬在它面前。\n\n` +
          `另外三个休眠舱亮着红灯：唤醒程序失败。只有你——${name}——醒了。\n\n` +
          `对接舱门后面是一条断电的走廊，应急灯每隔几秒闪一下。头盔耳机里传来空间站的循环广播，夹着电流声，一遍又一遍：“……${name}，如果你听到这段话，不要相信灯塔……”那是你自己的声音。`,
        dialogue: [{ speaker: '灯塔', text: '欢迎登站，访客。检测到一名……熟悉的生命体征。需要我为您带路吗？' }],
        choices: ['沿走廊前往数据核心', '先去反应堆舱恢复电力', '询问「灯塔」站员们去了哪里', '回船上检查同伴的休眠舱'],
      },
    };
  },
  isOver: (s) => (typeof s.stats.氧气 === 'number' && s.stats.氧气 <= 0) || (typeof s.stats.理智 === 'number' && s.stats.理智 <= 0),
};

export const harborWorld: WorldDef = {
  id: 'harbor',
  title: '雾港疑云 · 侦探事务所',
  emoji: '🕵️',
  cover: ['#374151', '#0f766e'],
  blurb: '1926 年的雾港，一位钟表匠在反锁的店铺里失踪。你是事务所里唯一没被债主带走的侦探。',
  description:
    '虚构的港口城市「雾港」，终年不散的海雾里藏着走私船、帮派与旧贵族的秘密。' +
    '你经营着一家快要倒闭的侦探事务所。这天清晨，一位戴面纱的委托人放下一只停摆的怀表和一笔定金：' +
    '她的父亲、老钟表匠，在从内反锁的店铺里凭空消失了。每回合约半天：走访、盯梢、查档案、对质，拼出真相。',
  tags: ['悬疑', '历史'],
  stats: [
    { key: '线索', display: 'number', initial: 0, min: 0, max: 99, unit: '条' },
    { key: '体力', display: 'bar', initial: 80, min: 0, max: 100 },
    { key: '名声', display: 'bar', initial: 30, min: 0, max: 100 },
    { key: '经费', display: 'money', initial: 120, min: 0, unit: '镑' },
    { key: '危险', display: 'bar', initial: 10, min: 0, max: 100, inverse: true },
  ],
  setup: [{ key: 'name', label: '侦探的名字', type: 'text', placeholder: '例如：闻笛' }],
  playCount: 41700,
  rating: 4.4,
  turnUnit: '半天',
  systemPrompt: (setup) => `【世界】《雾港疑云》：原创的 1920 年代风格侦探故事，地点是虚构的港口城市「雾港」。
【玩家身份】${setup.name || '私家侦探'}，一家濒临倒闭的侦探事务所的主人。
【案件】老钟表匠霍洛威在从内反锁的店铺里失踪，只留下一只停在 3 点 17 分的怀表。委托人是他的女儿薇拉。相关人物：码头帮派头目「灰鸥」、退休的老警长贝克、钟表行会的会长、总在店对面卖花的少年阿七。真相由你设计并保持前后一致，线索要公平地逐步给出。
【玩法】每回合约半天。属性：线索(条)、体力/名声/危险(0-100)、经费(镑)。日期格式如 "1926年10月 第2天 夜"。危险达到 100 或体力归零时玩家遭遇不测（克制描写），gameOver。线索足够时玩家可以指认真相。
【语气】黑色电影式的冷幽默独白，潮湿、昏黄、克制。`,
  init: (setup) => {
    const name = (setup.name || '').trim() || '闻笛';
    return {
      setup: { ...setup, name },
      state: {
        stats: initialStats(harborWorld.stats),
        relationships: { 薇拉: { value: 10, note: '委托人' }, 贝克: { value: 20, note: '退休老警长' } },
        date: '1926年10月 第1天',
        flags: { 姓名: name, 停摆的怀表: true },
      },
      opening: {
        narrative:
          `雾港的早晨和夜晚没什么区别，都是灰的。你——${name}——正把最后一张催债单垫在咖啡杯下面，事务所的门被推开了。\n\n` +
          `来人戴着黑色面纱，把一只怀表放在你桌上。表针停在 3 点 17 分。“我父亲霍洛威，钟表街的老匠人。”她说，“三天前的夜里，他把自己反锁在店里，然后就不见了。门是从里面锁的，窗户钉死了二十年。”\n\n` +
          `她又放下一个信封，厚度足够你付清房租。海雾从门缝里渗进来，带着煤烟和咸鱼的味道。`,
        dialogue: [{ speaker: '薇拉', text: '警察说他是自己走的。可是一个连怀表都不肯离身的人，怎么会把它留在柜台上？' }],
        choices: ['去钟表街勘查反锁的店铺', '仔细检查这只停摆的怀表', '找老警长贝克打听消息', '向薇拉询问她父亲最近的异常'],
      },
    };
  },
  isOver: (s) => (typeof s.stats.危险 === 'number' && s.stats.危险 >= 100) || (typeof s.stats.体力 === 'number' && s.stats.体力 <= 0),
};
