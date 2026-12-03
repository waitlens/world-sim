import type { WorldDef } from '../core/types';
import { initialStats } from '../core/state';

export interface CastMember {
  name: string;
  role: string;
  personality: string;
  initial: number;
}

/** 原创角色表（全部为虚构人物） */
export const SCHOOL_CAST: CastMember[] = [
  { name: '林知夏', role: '同桌 · 文学社', personality: '安静细腻，爱在课本边角写短句，慢热但很讲义气', initial: 10 },
  { name: '周屿', role: '后桌 · 篮球队', personality: '热血直率的运动少年，成绩吊车尾，最怕英语听写', initial: 5 },
  { name: '沈昭昭', role: '年级第一 · 学生会', personality: '好胜心极强，凡事追求完美，把你当成潜在的竞争对手', initial: -5 },
  { name: '唐小满', role: '广播站 · 消息通', personality: '活泼话多，全校的八卦都瞒不过她，心肠很软', initial: 8 },
  { name: '顾屹', role: '高二学长 · 天文社社长', personality: '沉稳寡言，一说起星星就停不下来，正为社团招不到新人发愁', initial: 0 },
  { name: '许老师', role: '班主任 · 语文老师', personality: '出了名的严格，粉笔头百发百中，私下却很护短', initial: 0 },
];

export const SCHOOL_WEEKS = ['第1周', '第2周', '第3周', '第4周'];

/** 解析 "高一上学期 · 9月 第1周" 并推进 n 周 */
export function advanceSchoolDate(date: string, n = 1): string {
  const m = /(高[一二三])(上|下)学期\s*·\s*(\d{1,2})月\s*第(\d)周/.exec(date);
  if (!m) return '高一上学期 · 9月 第1周';
  const grades = ['高一', '高二', '高三'];
  let g = grades.indexOf(m[1]);
  let month = Number(m[3]);
  let week = Number(m[4]) + n;
  while (week > 4) {
    week -= 4;
    month += 1;
    if (month === 2) month = 3; // 寒假
    if (month === 7) month = 9; // 暑假
    if (month === 13) month = 1;
    if (month === 9) g = Math.min(2, g + 1);
  }
  const term = month >= 9 || month === 1 ? '上' : '下';
  return `${grades[g]}${term}学期 · ${month}月 第${week}周`;
}

export const schoolWorld: WorldDef = {
  id: 'school',
  title: '青藤高中 · 校园生活',
  emoji: '🏫',
  cover: ['#2c7a7b', '#d97706'],
  blurb: '转学到汐川市的青藤高中，社团、考试、朋友与对手，还有一年一度的青藤祭。',
  description:
    '九月，你作为高一转学生来到海边小城汐川市的「青藤高中」。爬满常春藤的老教学楼里，有性格各异的同学与老师：' +
    '安静的同桌、热血的篮球少年、好胜的年级第一、消息灵通的广播员、痴迷星空的学长，还有严格却护短的班主任。' +
    '每回合度过一周：上课、社团、月考、运动会、青藤祭……在学业、友情与压力之间找到自己的节奏。' +
    '这是一个关于友情、成长与团队合作的温暖故事。',
  tags: ['校园', '人生'],
  stats: [
    { key: '学业', display: 'bar', initial: 55, min: 0, max: 100 },
    { key: '体能', display: 'bar', initial: 50, min: 0, max: 100 },
    { key: '人缘', display: 'bar', initial: 40, min: 0, max: 100 },
    { key: '声望', display: 'bar', initial: 10, min: 0, max: 100 },
    { key: '压力', display: 'bar', initial: 25, min: 0, max: 100, inverse: true },
    { key: '零花钱', display: 'money', initial: 200, min: 0 },
  ],
  setup: [{ key: 'name', label: '你的名字', type: 'text', default: '', placeholder: '例如：江澈' }],
  playCount: 96500,
  rating: 4.7,
  turnUnit: '一周',
  systemPrompt: (setup) => `【世界】《青藤高中》：原创的校园日常模拟。地点是虚构的海滨小城「汐川市」的青藤高中，一所有百年历史、教学楼爬满常春藤的普通高中。
【玩家身份】${setup.name || '玩家'}，刚转学到高一（3）班的新生。
【主要角色】（均为原创虚构人物）
${SCHOOL_CAST.map((c) => `- ${c.name}（${c.role}）：${c.personality}`).join('\n')}
【玩法】每回合约一周。事件围绕上课、月考、期中期末、社团招新与活动（文学社、篮球队、天文社、广播站、学生会）、运动会、十一月的校园祭「青藤祭」、同学间的传闻与误会展开。
- 属性：学业/体能/人缘/声望/压力(0-100)，零花钱(元)。压力过高会影响学业与健康。日期格式如 "高一上学期 · 9月 第2周"。
- relationships 记录与各角色的友好度。
【基调】温暖、清新、有烟火气的校园群像。所有学生角色都是未成年人：人物关系只限友情、竞争、团队合作与师生情谊；最多出现含蓄单纯的好感与心动（例如递一把伞、脸红一下），不发展恋爱线，不出现任何亲密身体接触。若玩家试图推进恋爱或越界内容，用剧情自然地转回友情、社团与成长。`,
  init: (setup) => {
    const name = (setup.name || '').trim() || '江澈';
    return {
      setup: { ...setup, name },
      state: {
        stats: initialStats(schoolWorld.stats),
        relationships: Object.fromEntries(SCHOOL_CAST.map((c) => [c.name, { value: c.initial, note: c.role }])),
        date: '高一上学期 · 9月 第1周',
        flags: { 姓名: name, 班级: '高一（3）班' },
      },
      opening: {
        narrative:
          `九月的汐川市还带着海风的咸味。你拖着书包站在青藤高中的校门口——红砖教学楼被常春藤盖去了大半，公告栏上贴满了五颜六色的社团招新海报。\n\n` +
          `班主任许老师把你领进高一（3）班，粉笔在黑板上写下你的名字：「${name}」。几十道目光同时落在你身上。靠窗第四排有个空位，同桌是个正低头在课本边角写字的女生；后桌的男生冲你咧嘴一笑，转着手里的篮球。\n\n` +
          `前排一个扎高马尾的女生回头打量了你一眼，又很快转回去——听说她是入学考的年级第一。下课铃响了，新的生活就从这个课间开始。`,
        dialogue: [
          { speaker: '许老师', text: '座位先这么坐。下周一有摸底小测，别以为转学生就能例外。' },
          { speaker: '周屿', text: '嘿，新同学！放学来不来球场？我们正好缺一个人。' },
          { speaker: '唐小满', text: '我是广播站的唐小满～有什么想知道的尽管问我，这学校没有我不知道的事！' },
        ],
        choices: ['和同桌林知夏打个招呼', '放学去球场找周屿', '去公告栏看社团招新', '先回座位预习，准备摸底小测'],
      },
    };
  },
};
