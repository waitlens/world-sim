import type { WorldDef } from '../core/types';
import { initialStats } from '../core/state';
import { WW2_MAP, initialProvinces } from './ww2map';

export interface NationInfo {
  id: string;
  name: string;
  leaderTitle: string;
  desc: string;
  stats: { 工业: number; 兵力: number; 士气: number; 外交: number; 补给: number };
  opening: string;
  advisor: { speaker: string; text: string };
  choices: string[];
}

export const NATIONS: NationInfo[] = [
  {
    id: 'GER', name: '德国', leaderTitle: '最高统帅部', desc: '军力强盛、四面受敌，时间不在你这边',
    stats: { 工业: 78, 兵力: 150, 士气: 80, 外交: 35, 补给: 60 },
    opening: '1939 年 9 月的清晨，柏林的作战室里烟雾缭绕。东线的集团军已在边境展开，西线只留下薄弱的守备部队。参谋们等待着你的决定：这场豪赌一旦开始，就再没有回头路。',
    advisor: { speaker: '总参谋长', text: '装甲部队已就位。但请记住，西边的英法不会永远袖手旁观，我们的燃料只够打一场短促的战争。' },
    choices: ['进攻 波兰', '加强西线防御', '与苏联秘密谈判', '扩大军工生产'],
  },
  {
    id: 'UK', name: '英国', leaderTitle: '战时内阁', desc: '海上霸主，陆军薄弱，帝国遍布全球',
    stats: { 工业: 70, 兵力: 90, 士气: 72, 外交: 70, 补给: 75 },
    opening: '1939 年 9 月，伦敦的天空灰蒙蒙的。唐宁街的内阁会议室里，一份份电报摊在长桌上：欧陆的局势正急转直下。皇家海军依旧强大，但远征军的规模小得可怜。',
    advisor: { speaker: '海军大臣', text: '只要海峡还在我们手里，这座岛就不会沦陷。可是大陆上的盟友能撑多久，就难说了。' },
    choices: ['向法国派遣远征军', '实施海上封锁', '扩充皇家空军', '争取美国的援助'],
  },
  {
    id: 'FRA', name: '法国', leaderTitle: '最高战争委员会', desc: '陆军庞大、防线坚固，但思想仍停留在上一场战争',
    stats: { 工业: 60, 兵力: 120, 士气: 58, 外交: 60, 补给: 65 },
    opening: '1939 年 9 月，巴黎。总动员令已经张贴在每一座市政厅的门口。漫长的东部防线里灯火通明，将军们坚信混凝土与火炮能挡住一切，可北边的平原却门户洞开。',
    advisor: { speaker: '陆军总司令', text: '防线固若金汤。只是……阿登森林那一段，我们一直认为装甲部队无法通过。' },
    choices: ['增援北部边境', '趁德军东顾进攻 德国西部', '改革装甲部队编制', '与英国协调作战计划'],
  },
  {
    id: 'SOV', name: '苏联', leaderTitle: '最高统帅部大本营', desc: '幅员辽阔、人力无穷，军队尚在重建',
    stats: { 工业: 68, 兵力: 180, 士气: 60, 外交: 40, 补给: 50 },
    opening: '1939 年 9 月，莫斯科。克里姆林宫的地图桌上，西部边境被红蓝铅笔画得密密麻麻。军队规模庞大，但军官团元气未复；工业正在向东延伸，时间是你最需要的东西。',
    advisor: { speaker: '总参谋长', text: '西边的邻居迟早会成为敌人。我们需要缓冲地带，也需要至少两年时间整训部队。' },
    choices: ['进驻 波兰东部', '向 波罗的海三国 施压', '整训红军军官团', '把重工业迁往乌拉尔'],
  },
  {
    id: 'ITA', name: '意大利', leaderTitle: '最高统帅部', desc: '地中海的野心家，工业与装备都捉襟见肘',
    stats: { 工业: 45, 兵力: 80, 士气: 55, 外交: 50, 补给: 45 },
    opening: '1939 年 9 月，罗马。阳台下的广场依旧喧闹，可军需部门的报告令人不安：钢铁、燃料、卡车样样短缺。地中海就在眼前，北非的殖民地则隔海相望。',
    advisor: { speaker: '外交大臣', text: '我们可以等，等到胜负将分时再下注。贸然参战，舰队的燃料撑不过一年。' },
    choices: ['保持“非交战”状态观望', '进攻 希腊', '从利比亚进攻 埃及', '整顿军工与补给'],
  },
  {
    id: 'POL', name: '波兰', leaderTitle: '总司令部', desc: '地狱难度：夹在两大强邻之间，孤立无援',
    stats: { 工业: 30, 兵力: 60, 士气: 75, 外交: 55, 补给: 40 },
    opening: '1939 年 9 月，华沙。边境的侦察报告一份比一份紧急：西面的装甲纵队已经完成集结，东面的邻居则沉默得令人不安。盟友的承诺写在纸上，可他们的军队远在千里之外。',
    advisor: { speaker: '总司令', text: '我们无法守住每一寸边境。要么退守维斯瓦河，要么把希望押在盟友身上。' },
    choices: ['全军退守维斯瓦河防线', '恳请英法立即开辟西线', '沿边境全线抵抗', '把政府与黄金储备转移到东南'],
  },
  {
    id: 'USA', name: '美国', leaderTitle: '白宫', desc: '地图之外的巨人：工业无敌，但国内孤立主义盛行',
    stats: { 工业: 100, 兵力: 40, 士气: 60, 外交: 65, 补给: 90 },
    opening: '1939 年 9 月，华盛顿。大西洋彼岸的战火通过无线电传进千家万户，可国会山上的主流声音依然是“这不是我们的战争”。工厂的潜力无与伦比，陆军的规模却排不进世界前十。',
    advisor: { speaker: '国务卿', text: '民意还没有准备好。但我们可以先成为“民主国家的兵工厂”。' },
    choices: ['推动修改中立法案', '启动两洋海军扩建', '向英法出售军火', '发表炉边谈话争取民意'],
  },
  {
    id: 'JAP', name: '日本', leaderTitle: '大本营', desc: '地图之外的远东强权：海军精锐，资源匮乏',
    stats: { 工业: 55, 兵力: 110, 士气: 78, 外交: 35, 补给: 40 },
    opening: '1939 年 9 月，东京。欧洲开战的消息传来，大本营里陆军与海军又一次争执不下：北进，还是南进？石油储备的数字，像一只沙漏悬在所有人头顶。',
    advisor: { speaker: '海军军令部长', text: '没有石油，联合舰队只是一堆废铁。无论往哪里去，都要先解决资源。' },
    choices: ['与欧洲各国谈判资源贸易', '扩充航空母舰部队', '观望欧洲战局', '寻求与苏联缓和关系'],
  },
];

export function nationById(id: string): NationInfo {
  return NATIONS.find((n) => n.id === id) ?? NATIONS[0];
}

export const ww2World: WorldDef = {
  id: 'ww2',
  title: '烽火 1939 · 二战大战略',
  emoji: '🎖️',
  cover: ['#3b4a2f', '#8a5a2b'],
  blurb: '选择一个国家，从 1939 年 9 月开始改写历史。地图上的每一块颜色，都由你的决策决定。',
  description:
    '1939 年 9 月，欧洲再次站在悬崖边缘。你将执掌一个国家的战争机器：调动军团、经营工业、纵横外交。' +
    '每回合约为一个月，AI 主持人会扮演各国政府、将领与你的幕僚，对你的每一个自由指令做出推演。' +
    '动态地图覆盖欧洲、北非与中东共 40 个地区，领土易手会实时改变颜色。历史只是起点，结局由你书写。',
  tags: ['战争', '策略', '历史'],
  stats: [
    { key: '工业', display: 'bar', initial: 60, min: 0, max: 100 },
    { key: '兵力', display: 'number', initial: 100, min: 0, max: 999, unit: '万' },
    { key: '士气', display: 'bar', initial: 70, min: 0, max: 100 },
    { key: '外交', display: 'bar', initial: 50, min: 0, max: 100 },
    { key: '补给', display: 'bar', initial: 60, min: 0, max: 100 },
  ],
  setup: [
    {
      key: 'nation',
      label: '选择国家',
      type: 'select',
      default: 'GER',
      options: NATIONS.map((n) => ({ value: n.id, label: n.name, desc: n.desc })),
    },
  ],
  playCount: 128400,
  rating: 4.8,
  map: WW2_MAP,
  turnUnit: '一个月',
  systemPrompt: (setup) => {
    const n = nationById(setup.nation);
    return `【世界】《烽火 1939》：一款二战大战略文字模拟。时间从 1939 年 9 月开始，每回合约一个月。
【玩家身份】玩家是${n.name}的最高决策者（${n.leaderTitle}），势力 ID 为 ${n.id}。
【玩法】玩家下达军事、外交、经济、科研等自由指令；你推演结果，扮演各国政府、将领、外交官和玩家的幕僚。
- 战役结果取决于兵力、工业、补给、士气、地形与对手实力，不要让玩家无条件获胜，也不要无故惩罚。
- 其他国家会依据自身利益主动行动（宣战、结盟、进攻），世界不会等待玩家。
- 领土易手时，在 state.provinces 中写明 {"地区ID": "新势力ID"}；一回合内的领土变化不宜超过 3 个地区。
- 属性：工业(0-100)、兵力(万人)、士气(0-100)、外交(0-100)、补给(0-100)。日期格式如 "1939年10月"。
- 可以出现历史人物作为各国领导人，但保持克制、中立的战史口吻；不美化侵略与暴行，针对平民的暴行不可作为玩法。
【语气】冷静、凝练的战史与作战室风格。`;
  },
  init: (setup) => {
    const n = nationById(setup.nation);
    return {
      setup: { ...setup, nation: n.id },
      state: {
        stats: initialStats(ww2World.stats, n.stats),
        relationships: {},
        date: '1939年9月',
        provinces: initialProvinces(),
        flags: { 执政: n.name },
      },
      opening: {
        narrative: `${n.opening}\n\n你现在是${n.name}的最高决策者。地图上的每一个地区都可能易手——用你自己的话下达命令，或从下面的建议里挑一个开始。`,
        dialogue: [n.advisor],
        choices: n.choices,
      },
    };
  },
};
