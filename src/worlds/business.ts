import type { WorldDef } from '../core/types';
import { initialStats } from '../core/state';

export const BIZ_CITIES = [
  { value: '南湾市', label: '南湾市', desc: '刚刚对外开放的沿海城市，机会多、规矩少' },
  { value: '北岭市', label: '北岭市', desc: '重工业老城，人才与设备扎实，观念保守' },
  { value: '江州市', label: '江州市', desc: '内陆商贸枢纽，市场大、物流难' },
];

export const BIZ_INDUSTRIES = [
  { value: '电子', label: '电子制造', desc: '从收音机、计算器做起', first: '一批组装收音机的散件' },
  { value: '游戏', label: '电子游戏', desc: '街机与家用游戏机的黄金年代即将到来', first: '两台二手街机主板' },
  { value: '零售', label: '零售连锁', desc: '从一间小铺到遍布全国的门店', first: '街角一间二十平米的铺面' },
  { value: '软件', label: '软件与网络', desc: '起步艰难，但九十年代的浪潮属于你', first: '一台托人捎回来的微型计算机' },
];

/** 时代大事件（按年份触发，通用化描述，不涉及真实企业家） */
export const BIZ_ERAS: [number, string][] = [
  [1981, '个人计算机开始走进办公室，「微电脑」成了报纸上的新名词。'],
  [1983, '家用游戏机市场经历了一轮过热后的崩盘与洗牌，活下来的厂商反而迎来新机会。'],
  [1985, '消费电子大爆发：随身听、录像机、彩电成为家家户户的「新三件」。'],
  [1988, '通货膨胀抬头，抢购风潮席卷各地，原材料价格一日三变。'],
  [1992, '新一轮开放浪潮到来，下海经商成为潮流，外资与合资企业蜂拥而至。'],
  [1995, '互联网开始商用，「信息高速公路」成为最时髦的词。'],
  [1997, '区域性金融风暴来袭，出口订单骤减，银行收紧了贷款。'],
  [2000, '互联网泡沫破裂，一夜之间无数网站关门，但真正的用户还在增长。'],
  [2003, '电子商务与网络游戏兴起，宽带走进寻常人家。'],
  [2007, '触屏智能手机问世，移动互联网的大门被推开。'],
  [2008, '全球金融危机爆发，需求萎缩，现金为王。'],
  [2012, '移动应用全面爆发，人人都在谈论「平台」与「生态」。'],
  [2016, '人工智能与云计算成为新的风口，资本疯狂涌入。'],
];

/** 解析 "1980年 Q1" 并推进 n 个季度 */
export function advanceQuarter(date: string, n = 1): string {
  const m = /(\d{4})\s*年\s*Q?(\d)?/.exec(date);
  let y = m ? Number(m[1]) : 1980;
  let q = m && m[2] ? Number(m[2]) : 1;
  q += n;
  while (q > 4) {
    q -= 4;
    y += 1;
  }
  return `${y}年 Q${q}`;
}

export const businessWorld: WorldDef = {
  id: 'business',
  title: '起风了 · 商业帝国',
  emoji: '📈',
  cover: ['#92400e', '#1e3a8a'],
  blurb: '1980 年，带着一万块钱和一个念头白手起家。每回合一个季度，穿越四十年的技术浪潮。',
  description:
    '1980 年春天，你辞掉了工作，揣着全部积蓄准备创业。选一座城市、一个行业，从一间仓库或一个柜台做起。' +
    '每回合代表一个季度：招人、研发、定价、融资、打广告、应对对手与政策。' +
    '个人计算机、家用游戏机、互联网、移动时代……时代的风口一个接一个到来，抓住它，或者被它掀翻。' +
    '所有公司与人物均为虚构。',
  tags: ['商战', '历史', '策略'],
  stats: [
    { key: '现金', display: 'money', initial: 1, unit: '万' },
    { key: '公司估值', display: 'money', initial: 2, min: 0, unit: '万' },
    { key: '员工数', display: 'number', initial: 1, min: 0, unit: '人' },
    { key: '市场份额', display: 'bar', initial: 0, min: 0, max: 100, unit: '%' },
    { key: '声誉', display: 'bar', initial: 20, min: 0, max: 100 },
    { key: '风险', display: 'bar', initial: 20, min: 0, max: 100, inverse: true },
  ],
  setup: [
    { key: 'company', label: '公司名称', type: 'text', default: '', placeholder: '例如：远帆' },
    { key: 'city', label: '起家城市', type: 'select', default: '南湾市', options: BIZ_CITIES },
    { key: 'industry', label: '起步行业', type: 'select', default: '电子', options: BIZ_INDUSTRIES.map(({ value, label, desc }) => ({ value, label, desc })) },
  ],
  playCount: 74200,
  rating: 4.6,
  turnUnit: '一个季度',
  systemPrompt: (setup) => `【世界】《起风了》：商业经营模拟。时间从 1980 年第一季度开始，每回合一个季度。背景是一个正在走向开放的虚构国家，城市为虚构的「${setup.city || '南湾市'}」。
【玩家身份】白手起家的创业者，公司名「${setup.company || '远帆'}」，起步行业：${setup.industry || '电子'}。
【玩法】玩家做出经营决策（产品、招聘、定价、渠道、融资、并购、公关等），你推演市场反馈、对手动作与政策变化，扮演员工、合伙人、对手、银行与官员。
- 属性：现金(万元，可为负)、公司估值(万元)、员工数、市场份额(0-100%)、声誉(0-100)、风险(0-100，越高越危险)。日期格式如 "1980年 Q2"。
- 按年代引入真实的技术与经济浪潮（个人计算机、家用游戏机、互联网、移动互联网、金融危机等）作为时代背景，但所有公司与人物必须是虚构的，不出现真实在世的企业家。
- 现金长期为负或风险达到 100 时公司破产，gameOver 设为 true。
- 结果要有商业逻辑：冒进有风险，保守会错过机会。
【语气】干练的商业纪实风格，带一点年代感。`,
  init: (setup) => {
    const company = (setup.company || '').trim() || '远帆';
    const city = BIZ_CITIES.find((c) => c.value === setup.city) ?? BIZ_CITIES[0];
    const ind = BIZ_INDUSTRIES.find((i) => i.value === setup.industry) ?? BIZ_INDUSTRIES[0];
    return {
      setup: { ...setup, company, city: city.value, industry: ind.value },
      state: {
        stats: initialStats(businessWorld.stats),
        relationships: { 老周: { value: 30, note: '合伙人 · 技术' } },
        date: '1980年 Q1',
        flags: { 公司: `${company}（${ind.label}）`, 城市: city.value },
      },
      opening: {
        narrative:
          `1980 年的春天，${city.value}——${city.desc}。街上的自行车铃声此起彼伏，墙上新刷的标语还没干透。\n\n` +
          `你辞掉了厂里的铁饭碗，把全部积蓄一万块钱换成了${ind.first}，在一间漏雨的旧仓库门口挂上了一块手写的牌子：「${company}」。` +
          `唯一的合伙人是你的老同学老周，一个能把任何机器拆开再装回去的技术迷。\n\n` +
          `没有订单，没有客户，也没有人相信你们能成。但风已经起来了。第一个季度，你打算怎么开始？`,
        dialogue: [{ speaker: '老周', text: '钱只够撑三个月。要么先接点能马上回款的小活，要么赌一把，直接做咱们自己的产品。你拿主意。' }],
        choices: ['先接代工小单，赚第一桶金', '集中全力研发自己的产品', '去跑市场，摸清客户需求', '找亲戚朋友再借一笔钱'],
      },
    };
  },
  isOver: (state) => typeof state.stats.风险 === 'number' && state.stats.风险 >= 100,
};
