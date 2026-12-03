// 人生模拟的随机素材（全部为原创的通用素材）

export interface CountryData {
  name: string;
  cities: string[];
  surnames: string[];
  male: string[];
  female: string[];
  /** 姓在前（东亚习惯） */
  surnameFirst: boolean;
}

export const COUNTRIES: CountryData[] = [
  {
    name: '中国', cities: ['上海', '成都', '哈尔滨', '广州', '西安', '泉州'], surnameFirst: true,
    surnames: ['陈', '林', '周', '沈', '顾', '许', '宋', '梁', '苏', '贺'],
    male: ['建国', '明远', '志强', '云舟', '家树', '怀瑾', '立新', '书桓'],
    female: ['秀兰', '静怡', '婉清', '月华', '淑贞', '晓棠', '若兰', '念慈'],
  },
  {
    name: '日本', cities: ['大阪', '札幌', '福冈', '仙台', '长崎'], surnameFirst: true,
    surnames: ['佐藤', '高桥', '小林', '藤原', '森田', '水野'],
    male: ['健一', '和也', '修平', '诚', '拓海', '浩二'],
    female: ['美咲', '千代', '由纪', '绫', '和子', '真央'],
  },
  {
    name: '美国', cities: ['芝加哥', '波士顿', '新奥尔良', '西雅图', '丹佛'], surnameFirst: false,
    surnames: ['米勒', '卡特', '海斯', '布鲁克斯', '沃克', '里德'],
    male: ['詹姆斯', '亨利', '西奥多', '弗兰克', '内森', '欧文'],
    female: ['露西', '艾琳', '玛格丽特', '海伦', '克莱尔', '诺拉'],
  },
  {
    name: '英国', cities: ['曼彻斯特', '爱丁堡', '利物浦', '布里斯托', '约克'], surnameFirst: false,
    surnames: ['哈珀', '惠特利', '埃利斯', '彭罗斯', '巴洛', '弗莱彻'],
    male: ['阿瑟', '乔治', '埃德蒙', '休', '塞缪尔', '罗伯特'],
    female: ['伊迪丝', '罗莎', '艾达', '维奥拉', '贝丝', '梅布尔'],
  },
  {
    name: '法国', cities: ['里昂', '马赛', '南特', '波尔多', '斯特拉斯堡'], surnameFirst: false,
    surnames: ['杜兰', '莫罗', '勒菲弗', '贝尔纳', '吉罗', '马丁'],
    male: ['让', '吕克', '安托万', '马塞尔', '艾蒂安', '保罗'],
    female: ['玛侬', '克洛伊', '热娜维耶芙', '奥黛特', '莉亚', '科莱特'],
  },
  {
    name: '德国', cities: ['汉堡', '慕尼黑', '莱比锡', '科隆', '德累斯顿'], surnameFirst: false,
    surnames: ['霍夫曼', '克劳泽', '舒尔茨', '韦伯', '林德纳', '哈特曼'],
    male: ['卡尔', '弗里茨', '奥托', '约纳斯', '恩斯特', '马蒂亚斯'],
    female: ['安娜', '格蕾塔', '莉泽', '玛尔塔', '埃尔莎', '汉娜'],
  },
  {
    name: '巴西', cities: ['萨尔瓦多', '累西腓', '库里蒂巴', '贝伦', '阿雷格里港'], surnameFirst: false,
    surnames: ['席尔瓦', '科斯塔', '罗沙', '阿尔梅达', '皮雷斯', '巴罗斯'],
    male: ['若昂', '拉斐尔', '蒂亚戈', '卡埃塔诺', '马特乌斯', '布鲁诺'],
    female: ['伊莎贝拉', '卢西亚', '玛丽安娜', '卡米拉', '比阿特丽斯', '莱蒂西亚'],
  },
  {
    name: '印度', cities: ['孟买', '加尔各答', '班加罗尔', '斋浦尔', '科钦'], surnameFirst: false,
    surnames: ['夏尔马', '梅农', '乔希', '班纳吉', '雷迪', '卡普尔'],
    male: ['阿尔琼', '拉维', '维克拉姆', '阿南德', '基兰', '罗汉'],
    female: ['普丽娅', '米拉', '阿妮塔', '卡维娅', '迪娅', '拉妮'],
  },
  {
    name: '埃及', cities: ['亚历山大', '开罗', '卢克索', '阿斯旺', '塞得港'], surnameFirst: false,
    surnames: ['哈桑', '法鲁克', '纳赛尔丁', '萨利姆', '曼苏尔', '优素福'],
    male: ['奥马尔', '塔里克', '卡里姆', '哈立德', '齐亚德', '萨米'],
    female: ['莱拉', '努尔', '法蒂玛', '亚斯敏', '萨尔玛', '哈娜'],
  },
];

export interface WealthTier {
  name: string;
  weight: number;
  money: number;
  fatherJobs: string[];
  motherJobs: string[];
}

export const WEALTH_TIERS: WealthTier[] = [
  { name: '贫寒', weight: 25, money: 200, fatherJobs: ['码头搬运工', '佃农', '矿工', '人力车夫', '泥瓦匠'], motherJobs: ['洗衣妇', '纺织女工', '帮佣', '小摊贩', '农妇'] },
  { name: '普通', weight: 40, money: 2000, fatherJobs: ['钳工', '邮差', '火车司机', '杂货店伙计', '木匠'], motherJobs: ['裁缝', '售货员', '护工', '食堂厨师', '小学代课老师'] },
  { name: '小康', weight: 25, money: 12000, fatherJobs: ['中学教师', '工程师', '报社编辑', '药剂师', '会计'], motherJobs: ['护士', '图书管理员', '钢琴教师', '打字员', '医生'] },
  { name: '富裕', weight: 10, money: 80000, fatherJobs: ['纺织厂主', '银行经理', '船运商人', '外科医生', '律师'], motherJobs: ['画廊主人', '大学讲师', '商行股东', '慈善基金理事', '歌剧演员'] },
];

export interface Talent {
  name: string;
  desc: string;
  bonus: Partial<Record<'健康' | '快乐' | '智力' | '外貌', number>>;
}

export const TALENTS: Talent[] = [
  { name: '过目不忘', desc: '学什么都快人一步', bonus: { 智力: 12 } },
  { name: '铁打的身板', desc: '几乎不生病', bonus: { 健康: 12 } },
  { name: '天生乐观', desc: '再糟的日子也能笑出来', bonus: { 快乐: 12 } },
  { name: '眉眼出众', desc: '走到哪里都引人注目', bonus: { 外貌: 12 } },
  { name: '绝对音感', desc: '听一遍就能哼出旋律', bonus: { 智力: 4, 快乐: 6 } },
  { name: '巧手', desc: '拆了的钟表总能装回去', bonus: { 智力: 6 } },
  { name: '能说会道', desc: '三言两语就能交到朋友', bonus: { 快乐: 4, 外貌: 4 } },
  { name: '运动神经', desc: '跑得快，跳得高', bonus: { 健康: 8, 外貌: 4 } },
  { name: '早慧', desc: '三岁就会问“为什么”', bonus: { 智力: 9 } },
  { name: '坚韧', desc: '摔倒了自己爬起来', bonus: { 健康: 5, 快乐: 5 } },
  { name: '数字直觉', desc: '对钱和数字格外敏感', bonus: { 智力: 7 } },
  { name: '动物缘', desc: '猫狗都爱围着转', bonus: { 快乐: 8 } },
];

export const ERA_NOTES: [number, string][] = [
  [1914, '蒸汽与电报的年代，世界正缓慢而坚定地加速。'],
  [1930, '战争的阴影刚刚散去，旧秩序摇摇欲坠。'],
  [1946, '萧条与硝烟交替笼罩着这个年代。'],
  [1965, '战后的废墟上，人们忙着重建生活，婴儿的啼哭随处可闻。'],
  [1985, '电视机走进千家万户，世界正变得越来越小。'],
  [2000, '计算机与流行音乐一起涌进日常，一切都显得充满可能。'],
  [2099, '互联网的浪潮席卷而来，新世纪的门刚刚推开。'],
];

export function eraNote(year: number): string {
  for (const [limit, text] of ERA_NOTES) if (year < limit) return text;
  return ERA_NOTES[ERA_NOTES.length - 1][1];
}
