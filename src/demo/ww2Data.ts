// 二战世界（演示模式）的数据：地名别名、防御强度、时间线事件、各国建议目标。叙事文案见 ww2Text.ts

export const REGION_ALIASES: [RegExp, string[]][] = [
  [/荷兰|比利时|卢森堡|低地/, ['BNL']],
  [/北非/, ['EGY', 'LBY', 'NAF']],
  [/巴尔干/, ['YUG', 'GRC', 'BGR', 'ROU', 'ALB']],
  [/北欧|斯堪的纳维亚/, ['DNK', 'NOR', 'SWE', 'FIN']],
  [/莫斯科/, ['SUC']],
  [/列宁格勒/, ['SUN']],
  [/高加索|斯大林格勒/, ['SUS']],
  [/基辅/, ['UKR']],
  [/巴黎|敦刻尔克|诺曼底/, ['FRN']],
  [/维希|马赛/, ['FRS']],
  [/柏林/, ['GEE']],
  [/鲁尔|莱茵/, ['GEW']],
  [/伦敦|不列颠/, ['GBR']],
  [/华沙/, ['PLW']],
  [/罗马|西西里/, ['ITS']],
  [/开罗|苏伊士/, ['EGY']],
  [/伊拉克|巴勒斯坦/, ['MEA']],
  [/突尼斯|阿尔及利亚|摩洛哥/, ['NAF']],
  [/波罗的海|立陶宛|拉脱维亚|爱沙尼亚/, ['BAL']],
];

/** 各势力守军的基础强度 */
export const DEFENSE: Record<string, number> = { NEU: 22, POL: 34, ITA: 46, FRA: 62, UK: 66, JAP: 60, SOV: 82, GER: 86, USA: 90 };

/** 各国的本土核心地区（全部丢失即战败） */
export const HOMELAND: Record<string, string[]> = {
  GER: ['GEW', 'GEE'],
  UK: ['GBR'],
  FRA: ['FRN', 'FRS'],
  SOV: ['SUC', 'SUN', 'SUS'],
  ITA: ['ITN', 'ITS'],
  POL: ['PLW', 'PLE'],
};

/** 演示模式下给各国的建议进攻目标（按顺序挑第一个尚未占领的） */
export const TARGETS: Record<string, string[]> = {
  GER: ['PLW', 'PLE', 'DNK', 'NOR', 'BNL', 'FRN', 'FRS', 'YUG', 'GRC', 'SUW', 'UKR', 'GBR'],
  UK: ['LBY', 'ITS', 'FRN', 'BNL', 'GEW', 'ITN'],
  FRA: ['GEW', 'LBY', 'ITN', 'GEE'],
  SOV: ['PLE', 'BAL', 'FIN', 'ROU', 'PLW', 'GEE'],
  ITA: ['GRC', 'EGY', 'YUG', 'FRS', 'NAF'],
  POL: ['GEE', 'CZE', 'BAL'],
  USA: ['NAF', 'ITS', 'FRN', 'GEW'],
  JAP: ['MEA', 'ARB', 'EGY'],
};

export interface TimelineEvent {
  date: string;
  actor: string;
  region: string;
  /** 目标当前须属于这些势力之一才会触发 */
  from: string[];
  text: string;
}

/** 其他国家的“历史惯性”行动：只有当行动方不是玩家时才会触发 */
export const TIMELINE: TimelineEvent[] = [
  { date: '1939年10月', actor: 'GER', region: 'PLW', from: ['POL'], text: '德军装甲部队突破边境，波兰西部在闪击战中陷落。' },
  { date: '1939年10月', actor: 'SOV', region: 'PLE', from: ['POL'], text: '苏联红军越过东部边境，进驻波兰东部。' },
  { date: '1940年4月', actor: 'GER', region: 'DNK', from: ['NEU'], text: '德军一日之内占领丹麦。' },
  { date: '1940年4月', actor: 'GER', region: 'NOR', from: ['NEU'], text: '德军在挪威沿岸多点登陆，控制了北海航道。' },
  { date: '1940年5月', actor: 'GER', region: 'BNL', from: ['NEU', 'UK', 'FRA'], text: '德军绕过坚固防线，席卷比荷卢低地。' },
  { date: '1940年6月', actor: 'GER', region: 'FRN', from: ['FRA', 'UK'], text: '德军装甲集群穿过阿登森林，法国北部失守。' },
  { date: '1940年7月', actor: 'SOV', region: 'BAL', from: ['NEU'], text: '苏联进驻并吞并了波罗的海三国。' },
  { date: '1941年4月', actor: 'GER', region: 'YUG', from: ['NEU'], text: '德军南下巴尔干，南斯拉夫迅速崩溃。' },
  { date: '1941年5月', actor: 'GER', region: 'GRC', from: ['NEU', 'UK'], text: '德军攻入希腊，英国远征军撤往克里特岛。' },
  { date: '1941年6月', actor: 'GER', region: 'SUW', from: ['SOV'], text: '德军在东线发动全面进攻，白俄罗斯方向的防线被撕开。' },
  { date: '1941年9月', actor: 'GER', region: 'UKR', from: ['SOV'], text: '基辅方向的合围战结束，德军占领乌克兰。' },
  { date: '1942年11月', actor: 'UK', region: 'LBY', from: ['ITA', 'GER'], text: '英军在沙漠中发起反攻，夺取了利比亚。' },
  { date: '1943年2月', actor: 'SOV', region: 'UKR', from: ['GER'], text: '苏军在冬季攻势中收复乌克兰。' },
  { date: '1943年7月', actor: 'USA', region: 'ITS', from: ['ITA', 'GER'], text: '盟军在西西里登陆，意大利南部易手。' },
  { date: '1944年6月', actor: 'USA', region: 'FRN', from: ['GER'], text: '盟军在法国北部海岸大规模登陆，第二战场开辟。' },
  { date: '1944年7月', actor: 'SOV', region: 'SUW', from: ['GER'], text: '苏军发动夏季攻势，收复白俄罗斯。' },
  { date: '1945年1月', actor: 'SOV', region: 'PLW', from: ['GER'], text: '苏军强渡维斯瓦河，进入波兰西部。' },
  { date: '1945年4月', actor: 'SOV', region: 'GEE', from: ['GER'], text: '苏军兵临柏林，德国东部陷落。' },
  { date: '1945年4月', actor: 'USA', region: 'GEW', from: ['GER'], text: '盟军渡过莱茵河，德国西部陷落。' },
];
