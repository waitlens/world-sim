import type { Rng, Session, WorldDef } from '../core/types';
import { pick, randInt, sample } from '../core/rng';
import { COUNTRIES, TALENTS, WEALTH_TIERS, eraNote, type CountryData, type WealthTier } from './lifeData';

function fullName(c: CountryData, surname: string, given: string): string {
  return c.surnameFirst ? surname + given : `${given}·${surname}`;
}

function pickTier(rng: Rng): WealthTier {
  let r = rng() * WEALTH_TIERS.reduce((n, t) => n + t.weight, 0);
  for (const t of WEALTH_TIERS) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return WEALTH_TIERS[1];
}

/** 解析 "1985年3月" 形式的日期 */
export function parseYm(date: string): { y: number; m: number } | null {
  const m = /(\d{3,4})\s*年\s*(\d{1,2})?/.exec(date);
  if (!m) return null;
  return { y: Number(m[1]), m: m[2] ? Math.min(12, Math.max(1, Number(m[2]))) : 1 };
}

export function addMonths(date: string, n: number): string {
  const d = parseYm(date) ?? { y: 1980, m: 1 };
  const total = d.y * 12 + (d.m - 1) + n;
  return `${Math.floor(total / 12)}年${(total % 12) + 1}月`;
}

export const lifeWorld: WorldDef = {
  id: 'life',
  title: '浮生一世 · 人生模拟',
  emoji: '🌱',
  cover: ['#1f6f5c', '#3a4fa3'],
  blurb: '随机投胎到 1900–2010 年间的某个家庭，一个月一个月地过完一生。死后还能让继承人接着活。',
  description:
    '出生年代、国家、城市、父母与天赋全部随机——你无法选择起点，但之后的每一步都由你决定。' +
    '默认每回合度过一个月，也可以说「快进一年」跳过平淡的日子。读书、谋生、交友、成家、冒险，或者什么都不做。' +
    '当生命走到终点，主持人会为你写下墓志铭；你的继承人将带着部分财富与名望，开始下一段人生。',
  tags: ['人生', '历史'],
  stats: [
    { key: '年龄', display: 'number', initial: 0, min: 0, max: 130, unit: '岁' },
    { key: '健康', display: 'bar', initial: 80, min: 0, max: 100 },
    { key: '快乐', display: 'bar', initial: 60, min: 0, max: 100 },
    { key: '智力', display: 'bar', initial: 50, min: 0, max: 100 },
    { key: '外貌', display: 'bar', initial: 50, min: 0, max: 100 },
    { key: '金钱', display: 'money', initial: 0 },
    { key: '声望', display: 'bar', initial: 0, min: 0, max: 100 },
  ],
  setup: [
    { key: 'name', label: '名字（留空则随机）', type: 'text', placeholder: '随机取名' },
    {
      key: 'start',
      label: '人生起点',
      type: 'select',
      default: '0',
      options: [
        { value: '0', label: '从出生开始', desc: '完整体验一生' },
        { value: '6', label: '从 6 岁入学开始', desc: '跳过婴幼儿期' },
        { value: '18', label: '从 18 岁成年开始', desc: '直接面对人生抉择' },
      ],
    },
    { key: 'seed', label: '随机种子（可选）', type: 'text', placeholder: '相同种子 = 相同出身' },
  ],
  playCount: 203900,
  rating: 4.9,
  turnUnit: '一个月（玩家说“快进 N 年”时一次跳过相应时间）',
  systemPrompt: (setup) => `【世界】《浮生一世》：写实风格的人生模拟。玩家从出生（或指定年龄）开始，默认每回合度过一个月。
【玩家身份】${setup._intro || '一个随机出身的普通人'}。
【玩法】
- 玩家用自由文字描述这个月想做的事；你描写结果、身边人的反应以及时代背景里的大事小事。
- 玩家说“快进一年 / 快进 N 年”时，用一段话概括这些年并一次性推进日期与年龄。
- 属性：年龄(岁)、健康/快乐/智力/外貌/声望(0-100)、金钱(当地货币单位，可为负债)。年龄每满一年 +1（用 state.set 写入）。日期格式如 "1985年3月"。
- 贴合出生年代与国家的真实历史氛围（战争、经济、科技变迁），但不要让真实在世人物成为主要角色。
- 幼年时期行动受限于年龄；未成年阶段不出现恋爱与亲密情节。成年后的感情只做含蓄描写。
- 健康降到 0 或寿终正寝时，gameOver 设为 true，并在 narrative 结尾写一段讣告与一句墓志铭。
【语气】温和、克制、带一点岁月感的文学笔调。`,
  init: (setup, rng) => {
    const heir = setup._heir === '1';
    const country = (heir && COUNTRIES.find((c) => c.name === setup._country)) || pick(rng, COUNTRIES);
    const city = heir && setup._city ? setup._city : pick(rng, country.cities);
    const tier = pickTier(rng);
    const gender = rng() < 0.5 ? '男' : '女';
    const surname = heir && setup._surname ? setup._surname : pick(rng, country.surnames);
    const given = pick(rng, gender === '男' ? country.male : country.female);
    const name = (setup.name || '').trim() || fullName(country, surname, given);
    const startAge = heir ? Math.max(0, Number(setup._age) || 0) : [0, 6, 18].includes(Number(setup.start)) ? Number(setup.start) : 0;
    const birthYear = heir ? Number(setup._startYear) - startAge : randInt(rng, 1900, 2010);
    const month = heir ? Number(setup._startMonth) || 1 : randInt(rng, 1, 12);
    const talents = sample(rng, TALENTS, 2);
    const father = fullName(country, surname, pick(rng, country.male));
    const mother = fullName(country, pick(rng, country.surnames.filter((s) => s !== surname)), pick(rng, country.female));
    const fatherJob = pick(rng, tier.fatherJobs);
    const motherJob = pick(rng, tier.motherJobs);
    const generation = heir ? Number(setup._generation) || 2 : 1;

    const base = { 健康: randInt(rng, 62, 90), 快乐: randInt(rng, 50, 78), 智力: randInt(rng, 35, 75), 外貌: randInt(rng, 35, 75) };
    for (const t of talents) for (const [k, v] of Object.entries(t.bonus)) base[k as keyof typeof base] = Math.min(100, base[k as keyof typeof base] + (v ?? 0));
    const money = heir ? Math.round(Number(setup._money) || 0) : startAge >= 18 ? Math.round(tier.money * 0.1) : 0;
    const fame = heir ? Math.round(Number(setup._fame) || 0) : 0;

    const relationships: Record<string, { value: number; note: string }> = {};
    const flags: Record<string, string | number | boolean> = {
      姓名: name,
      性别: gender,
      出生地: `${country.name}·${city}`,
      天赋: talents.map((t) => t.name).join('、'),
      _birthYear: birthYear,
      _birthMonth: month,
    };
    let narrative: string;
    if (heir) {
      flags.家世 = `第 ${generation} 代 · ${setup._parentName} 的继承人`;
      narrative =
        `${setup._parentName}的葬礼结束后，亲友们渐渐散去。你——${name}，今年 ${startAge} 岁——独自站在老屋的门口，手里是一串钥匙和一只旧木匣。\n\n` +
        `匣子里是上一代留下的全部：${money > 0 ? `大约 ${money} 的积蓄` : '几乎没有什么钱'}，以及一个在${city}${fame > 20 ? '颇有分量' : '还算清白'}的姓氏。` +
        `你身上有着「${talents[0].name}」和「${talents[1].name}」的天赋——${talents[0].desc}，${talents[1].desc}。\n\n` +
        `${birthYear + startAge} 年的${city}，${eraNote(birthYear + startAge)}这是家族的第 ${generation} 代，故事由你接着写下去。`;
    } else {
      flags.家境 = tier.name;
      flags.父亲 = `${father}（${fatherJob}）`;
      flags.母亲 = `${mother}（${motherJob}）`;
      relationships[father] = { value: randInt(rng, 55, 80), note: '父亲' };
      relationships[mother] = { value: randInt(rng, 60, 85), note: '母亲' };
      const birth = `${birthYear} 年 ${month} 月，${country.name}${city}。${eraNote(birthYear)}\n\n你出生在一个${tier.name}的家庭：父亲${father}是一名${fatherJob}，母亲${mother}是一名${motherJob}。他们给你取名「${name}」。`;
      const gift = `接生的人说，这孩子将来不一般——你似乎天生带着「${talents[0].name}」（${talents[0].desc}）与「${talents[1].name}」（${talents[1].desc}）。`;
      if (startAge === 0) narrative = `${birth}\n\n${gift}\n\n此刻你还只是襁褓里的婴儿，世界对你来说只有光、声音和母亲的气味。日子将一个月一个月地过去。`;
      else if (startAge === 6) narrative = `${birth}\n\n${gift}\n\n一晃六年过去。今天是你上小学的第一天，母亲替你理了理衣领，父亲难得请了半天假，站在巷口朝你挥手。`;
      else narrative = `${birth}\n\n${gift}\n\n十八年倏忽而过。你成年了，口袋里有一点点积蓄，面前是无数条岔路：继续读书、出去闯荡，还是留在${city}？`;
    }
    const choices =
      startAge < 6 ? ['咿呀学语，探索这个家', '快进一年', '快进到上学的年纪（快进六年）'] : startAge < 18 ? ['认真读书', '和街坊的孩子们一起玩', '帮家里干活', '快进一年'] : ['找一份工作', '继续求学深造', '出门闯荡看看世界', '快进一年'];

    const intro = `${name}，${gender}，${birthYear} 年生于${country.name}${city}，${heir ? `家族第 ${generation} 代继承人` : `家境${tier.name}`}，天赋：${talents.map((t) => t.name).join('、')}`;
    return {
      setup: { ...setup, name, _intro: intro },
      state: {
        stats: { 年龄: startAge, ...base, 金钱: money, 声望: fame },
        relationships,
        date: `${birthYear + startAge}年${month}月`,
        flags,
      },
      opening: { narrative, choices },
    };
  },
  isOver: (state) => typeof state.stats.健康 === 'number' && state.stats.健康 <= 0,
  heirSetup: (prev: Session, rng) => {
    const st = prev.state;
    const age = typeof st.stats.年龄 === 'number' ? st.stats.年龄 : 60;
    const money = typeof st.stats.金钱 === 'number' ? st.stats.金钱 : 0;
    const fame = typeof st.stats.声望 === 'number' ? st.stats.声望 : 0;
    const [country, city] = String(st.flags.出生地 ?? '').split('·');
    const parentName = String(st.flags.姓名 ?? prev.setup.name ?? '先人');
    const c = COUNTRIES.find((x) => x.name === country);
    const surname = c ? c.surnames.find((s) => (c.surnameFirst ? parentName.startsWith(s) : parentName.endsWith(s))) ?? '' : '';
    const ym = parseYm(st.date) ?? { y: 1980, m: 1 };
    return {
      _heir: '1',
      _generation: String(prev.generation + 1),
      _country: country || '',
      _city: city || '',
      _surname: surname,
      _parentName: parentName,
      _age: String(Math.max(0, Math.min(55, age - randInt(rng, 24, 32)))),
      _startYear: String(ym.y),
      _startMonth: String(ym.m),
      _money: String(Math.max(0, Math.round(money * 0.6))),
      _fame: String(Math.round(fame * 0.4)),
      name: '',
      start: '0',
    };
  },
};
